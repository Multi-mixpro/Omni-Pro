#!/usr/bin/env python3
"""
MIX-PRO Local Social Account Auto-Sync Worker (TikTok & YouTube Public Reader — Rp 0 & Anti-Ban).

Runs on your residential Windows PC (no login cookies, no browser automation, 0% ban risk).
Reads active TikTok/YouTube accounts from MIX-PRO, fetches public profile stats + latest 10 videos
via yt-dlp & public profile metadata, and pushes them cleanly to:
    POST https://mix-pro-roan.vercel.app/api/accounts-sync  (action: "push_worker")

Usage:
    python "d:/Project Video/Bakso Ujo/tools/sync_social_accounts.py"
    python "d:/Project Video/Bakso Ujo/tools/sync_social_accounts.py" --dry-run
    python "d:/Project Video/Bakso Ujo/tools/sync_social_accounts.py" --scope all

Environment variables (or loaded automatically from D:\\MIX-PRO\\MIX-PRO\\.env.local):
    MIXPRO_BASE_URL       Default: https://mix-pro-roan.vercel.app
    RENDER_WORKER_SECRET  (or CRON_SECRET)
"""

from __future__ import annotations

import argparse
import html as html_lib
import json
import os
import random
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

DEFAULT_BASE_URL = "https://mix-pro-roan.vercel.app"
DEFAULT_ENV_FILE = Path(r"D:\MIX-PRO\MIX-PRO\.env.local")
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)


def load_env_file(path: Path) -> None:
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = val


def api_request(
    url: str,
    secret: str,
    method: str = "GET",
    body: dict[str, Any] | None = None,
) -> dict[str, Any]:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {
        "Authorization": f"Bearer {secret}",
        "Accept": "application/json",
        "User-Agent": "MIX-PRO-LocalSyncWorker/1.0",
    }
    if data is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="ignore")
        raise RuntimeError(f"HTTP {exc.code} from {url}: {detail}") from exc


def fetch_tiktok_profile_public(profile_url: str) -> dict[str, Any]:
    """Reads public TikTok profile HTML rehydration JSON (followers, avatar, nickname) without any login cookie."""
    req = urllib.request.Request(
        profile_url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            html = resp.read().decode("utf-8", errors="ignore")
    except Exception:
        return {}

    m = re.search(
        r'<script[^>]+id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>(.*?)</script>',
        html,
        re.S,
    )
    if not m:
        return {}
    try:
        blob = json.loads(m.group(1))
        user_detail = blob.get("__DEFAULT_SCOPE__", {}).get("webapp.user-detail", {})
        user_info = user_detail.get("userInfo", {})
        user = user_info.get("user", {})
        stats = user_info.get("stats", {})
        followers = stats.get("followerCount")
        return {
            "followers": int(followers) if followers is not None else None,
            "avatar_url": user.get("avatarMedium") or user.get("avatarLarger") or user.get("avatarThumb") or "",
            "display_name": user.get("nickname") or "",
            "video_count": stats.get("videoCount"),
        }
    except Exception:
        return {}


def fetch_posts_with_ytdlp(profile_url: str, limit: int = 10) -> tuple[list[dict[str, Any]], int | None]:
    ytdlp = shutil.which("yt-dlp")
    if not ytdlp:
        raise RuntimeError("yt-dlp tidak ditemukan di PATH. Install via: pip install -U yt-dlp")

    cmd = [
        ytdlp,
        "--dump-single-json",
        "--flat-playlist",
        "--playlist-end",
        str(limit),
        "--no-warnings",
        "--skip-download",
        profile_url,
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=60, encoding="utf-8", errors="ignore")
    if proc.returncode != 0 or not proc.stdout.strip():
        err = (proc.stderr or proc.stdout or "yt-dlp failed").strip().splitlines()[-1]
        raise RuntimeError(err[:280])

    data = json.loads(proc.stdout)
    entries = data.get("entries") or []
    posts: list[dict[str, Any]] = []
    followers = data.get("channel_follower_count")

    for entry in entries[:limit]:
        if not isinstance(entry, dict):
            continue
        vid = str(entry.get("id") or "").strip()
        url = str(entry.get("webpage_url") or entry.get("url") or "").strip()
        if not vid or not url:
            continue
        ts = entry.get("timestamp")
        published_at = (
            datetime.fromtimestamp(int(ts), tz=timezone.utc).isoformat()
            if isinstance(ts, (int, float)) and ts > 0
            else None
        )
        thumbs = entry.get("thumbnails") or []
        thumb_url = ""
        if isinstance(thumbs, list) and thumbs:
            thumb_url = str(thumbs[-1].get("url") or "")
        elif entry.get("thumbnail"):
            thumb_url = str(entry.get("thumbnail"))

        posts.append(
            {
                "external_post_id": vid,
                "published_url": url,
                "title": str(entry.get("title") or entry.get("description") or "")[:200],
                "thumbnail_url": thumb_url[:1000],
                "published_at": published_at,
                "views": entry.get("view_count"),
                "likes": entry.get("like_count"),
                "comments": entry.get("comment_count"),
                "shares": entry.get("repost_count"),
            }
        )

    return posts, int(followers) if isinstance(followers, (int, float)) else None


def parse_compact_count(raw: str | None) -> int | None:
    if not raw:
        return None
    cleaned = raw.strip().replace("\u00a0", " ").lower()
    m = re.match(r"^([\d.,]+)\s*(k|rb|ribu|m|jt|juta|b|miliar)?\b", cleaned, re.I)
    if not m:
        return None
    num_str = m.group(1)
    suffix = (m.group(2) or "").lower()
    mult = 1
    if suffix in {"k", "rb", "ribu"}:
        mult = 1_000
    elif suffix in {"m", "jt", "juta"}:
        mult = 1_000_000
    elif suffix in {"b", "miliar"}:
        mult = 1_000_000_000
    if mult > 1:
        norm = num_str.replace(",", ".")
    else:
        norm = re.sub(r"[.,](?=\d{3}\b)", "", num_str).replace(",", ".")
    try:
        return int(round(float(norm) * mult))
    except Exception:
        return None


def fetch_instagram_profile_public(handle: str, profile_url: str) -> dict[str, Any]:
    """Reads public Instagram profile from residential IP (web_profile_info -> crawler OG -> /embed/) with zero login cookie."""
    clean = handle.strip().lstrip("@")
    if not clean:
        m_url = re.search(r"instagram\.com/([^/?#]+)", profile_url, re.I)
        clean = m_url.group(1) if m_url else ""
    if not clean:
        return {}

    # 1. Public web_profile_info JSON
    for host in ("www.instagram.com", "i.instagram.com"):
        ep = f"https://{host}/api/v1/users/web_profile_info/?username={urllib.parse.quote(clean)}"
        req = urllib.request.Request(
            ep,
            headers={
                "User-Agent": USER_AGENT,
                "Accept": "*/*",
                "x-ig-app-id": "936619743392459",
                "X-ASBD-ID": "129477",
                "X-Requested-With": "XMLHttpRequest",
                "Referer": f"https://www.instagram.com/{urllib.parse.quote(clean)}/",
                "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                body = resp.read().decode("utf-8", errors="ignore")
            if body.strip().startswith("{"):
                blob = json.loads(body)
                user = (blob.get("data") or {}).get("user") or {}
                if user:
                    followers = (user.get("edge_followed_by") or {}).get("count")
                    media_obj = user.get("edge_owner_to_timeline_media") or {}
                    posts: list[dict[str, Any]] = []
                    for edge in (media_obj.get("edges") or [])[:10]:
                        node = (edge or {}).get("node") or {}
                        sc = node.get("shortcode")
                        if not sc:
                            continue
                        cap_edges = (node.get("edge_media_to_caption") or {}).get("edges") or []
                        caption = ((cap_edges[0] or {}).get("node") or {}).get("text", "") if cap_edges else ""
                        ts = node.get("taken_at_timestamp")
                        posts.append(
                            {
                                "external_post_id": str(node.get("id") or sc),
                                "published_url": f"https://www.instagram.com/p/{sc}/",
                                "title": caption.splitlines()[0][:180] if caption else "",
                                "thumbnail_url": str(node.get("thumbnail_src") or node.get("display_url") or "")[:1000],
                                "published_at": datetime.fromtimestamp(int(ts), tz=timezone.utc).isoformat()
                                if isinstance(ts, (int, float)) and ts > 0
                                else None,
                                "views": node.get("video_view_count"),
                                "likes": (node.get("edge_liked_by") or {}).get("count")
                                or (node.get("edge_media_preview_like") or {}).get("count"),
                                "comments": (node.get("edge_media_to_comment") or {}).get("count"),
                            }
                        )
                    return {
                        "followers": int(followers) if isinstance(followers, (int, float)) else None,
                        "avatar_url": user.get("profile_pic_url_hd") or user.get("profile_pic_url") or "",
                        "display_name": user.get("full_name") or user.get("username") or clean,
                        "external_account_id": str(user.get("id") or ""),
                        "media_count": media_obj.get("count"),
                        "posts": posts,
                    }
        except Exception:
            pass

    # 2. Crawler UA OG meta tags
    target_url = f"https://www.instagram.com/{urllib.parse.quote(clean)}/"
    for ua in (
        "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
        "WhatsApp/2.24.24.79 A",
        USER_AGENT,
    ):
        req = urllib.request.Request(target_url, headers={"User-Agent": ua, "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8"})
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                if "/accounts/login" in (resp.geturl() or ""):
                    continue
                page = resp.read().decode("utf-8", errors="ignore")
            og_img = re.search(r'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)["\']', page, re.I)
            og_desc = re.search(r'<meta[^>]+property=["\']og:description["\'][^>]+content=["\']([^"\']+)["\']', page, re.I)
            og_title = re.search(r'<meta[^>]+property=["\']og:title["\'][^>]+content=["\']([^"\']+)["\']', page, re.I)
            avatar = html_lib.unescape(og_img.group(1)) if og_img else ""
            if "static.cdninstagram.com/rsrc.php" in avatar:
                avatar = ""
            desc = html_lib.unescape(og_desc.group(1)) if og_desc else ""
            title = html_lib.unescape(og_title.group(1)) if og_title else ""
            m_fol = re.search(r"([\d.,]+\s*(?:k|rb|ribu|m|jt|juta|b)?)\s*(?:followers?|pengikut)", desc, re.I)
            followers = parse_compact_count(m_fol.group(1)) if m_fol else None
            display_name = re.sub(r"\s*\(@[^)]+\)\s*[•·-]\s*Instagram.*$", "", title, flags=re.I).strip()
            if avatar or followers is not None:
                return {
                    "followers": followers,
                    "avatar_url": avatar,
                    "display_name": display_name or clean,
                    "posts": [],
                }
        except Exception:
            continue

    return {}


def normalize_profile_url(platform: str, handle: str, profile_url: str) -> str:
    if profile_url and profile_url.startswith(("http://", "https://")):
        return profile_url.strip()
    clean = handle.strip().lstrip("@")
    if not clean:
        return ""
    if platform == "tiktok":
        return f"https://www.tiktok.com/@{clean}"
    if platform == "youtube":
        return f"https://www.youtube.com/@{clean}"
    if platform == "instagram":
        return f"https://www.instagram.com/{clean}/"
    return ""


def run_sync_cycle(
    base_url: str,
    secret: str,
    cron_secret: str,
    scope: str,
    limit: int,
    dry_run: bool,
    notify_telegram: bool,
    window_hours: int,
) -> int:
    endpoint = f"{base_url}/api/accounts-sync"
    print(f"[MIX-PRO Sync] Mengambil daftar akun ({scope}) dari {endpoint}...")
    listing = api_request(f"{endpoint}?scope={scope}", secret=secret, method="GET")
    account_list = listing.get("accounts") or []
    print(f"[MIX-PRO Sync] Ditemukan {len(account_list)} akun aktif.")

    ok_count = 0
    fail_count = 0

    for acc in account_list:
        acc_id = acc["id"]
        platform = str(acc.get("platform") or "").lower()
        handle = str(acc.get("handle") or "")
        url = normalize_profile_url(platform, handle, str(acc.get("profile_url") or ""))
        if platform not in {"tiktok", "youtube", "instagram"} or not url:
            print(f"  - SKIP {handle} ({platform}): URL profil kosong atau bukan target worker lokal.")
            continue

        print(f"  > Sync {platform.upper()} {handle} ({url}) ...")
        try:
            posts: list[dict[str, Any]] = []
            followers: int | None = None
            profile_meta: dict[str, Any] = {}
            resolved_ext_id = ""

            if platform == "instagram":
                time.sleep(random.uniform(1.2, 2.4))
                ig_data = fetch_instagram_profile_public(handle, url)
                if not ig_data or (ig_data.get("followers") is None and not ig_data.get("avatar_url")):
                    raise RuntimeError("Profil publik Instagram tidak mengembalikan follower/foto (mungkin rate-limit sementara).")
                followers = ig_data.get("followers")
                posts = ig_data.get("posts") or []
                resolved_ext_id = str(ig_data.get("external_account_id") or "")
                profile_meta = {
                    "avatar_url": ig_data.get("avatar_url") or "",
                    "display_name": ig_data.get("display_name") or "",
                    "media_count": ig_data.get("media_count"),
                }
            else:
                posts, ytdlp_followers = fetch_posts_with_ytdlp(url, limit=limit)
                followers = ytdlp_followers
                if platform == "tiktok":
                    profile_meta = fetch_tiktok_profile_public(url)
                    if followers is None and profile_meta.get("followers") is not None:
                        followers = profile_meta["followers"]

            total_views = sum(int(p["views"]) for p in posts if isinstance(p.get("views"), (int, float)))
            payload: dict[str, Any] = {
                "action": "push_worker",
                "account_id": acc_id,
                "followers": followers,
                "views": total_views if total_views > 0 else None,
                "posts": posts,
                "meta": {
                    "worker": "local_pc_ig_public" if platform == "instagram" else "local_pc_ytdlp",
                    "posts_fetched": len(posts),
                    "avatar_url": profile_meta.get("avatar_url") or "",
                    "display_name": profile_meta.get("display_name") or "",
                    "followers": followers,
                },
            }
            if resolved_ext_id:
                payload["external_account_id"] = resolved_ext_id
            if dry_run:
                print(f"    [DRY-RUN] followers={followers}, recent_views={total_views}, posts={len(posts)}")
            else:
                res = api_request(endpoint, secret=secret, method="POST", body=payload)
                print(
                    f"    [OK] followers={followers}, views={total_views}, "
                    f"synced_posts={res.get('syncedPostsCount')}, matched_pubs={res.get('matchedPublicationsCount')}"
                )
            ok_count += 1
        except Exception as exc:
            fail_count += 1
            print(f"    [ERR] {handle}: {exc}")
            if not dry_run:
                try:
                    api_request(
                        endpoint,
                        secret=secret,
                        method="POST",
                        body={"action": "push_worker", "account_id": acc_id, "error": str(exc)[:300]},
                    )
                except Exception:
                    pass

    print(f"[MIX-PRO Sync] Selesai: {ok_count} OK, {fail_count} gagal.")

    if notify_telegram and not dry_run:
        tg_token = cron_secret or secret
        pulse_url = f"{base_url}/api/cron-digest?mode=content_pulse&hours={window_hours}"
        try:
            pulse_res = api_request(pulse_url, secret=tg_token, method="GET")
            print(
                f"[MIX-PRO Telegram] Laporan performa terkirim "
                f"(baru={pulse_res.get('new_uploads')}, total={pulse_res.get('total_posts')})."
            )
        except Exception as exc:
            print(f"[MIX-PRO Telegram] Gagal kirim laporan pulse: {exc}")

    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="MIX-PRO Local Social Account Auto-Sync Worker")
    parser.add_argument("--base-url", default="", help="Override MIX-PRO base URL")
    parser.add_argument("--scope", choices=["local", "all"], default="local", help="Account scope to fetch")
    parser.add_argument("--limit", type=int, default=10, help="Max recent videos per account")
    parser.add_argument("--dry-run", action="store_true", help="Read metrics locally without pushing to MIX-PRO")
    parser.add_argument(
        "--loop-hours",
        type=float,
        default=0.0,
        help="Jalankan berulang otomatis setiap N jam (contoh: 3 atau 6). 0 = sekali jalan.",
    )
    parser.add_argument(
        "--notify-telegram",
        action="store_true",
        help="Kirim laporan deteksi upload terbaru & performa konten ke Telegram setelah sync selesai.",
    )
    args = parser.parse_args()

    load_env_file(DEFAULT_ENV_FILE)
    base_url = (args.base_url or os.environ.get("MIXPRO_BASE_URL") or DEFAULT_BASE_URL).rstrip("/")
    secret = (os.environ.get("RENDER_WORKER_SECRET") or os.environ.get("CRON_SECRET") or "").strip()
    cron_secret = (os.environ.get("CRON_SECRET") or "").strip()
    if not secret:
        print("ERROR: RENDER_WORKER_SECRET atau CRON_SECRET belum ditemukan.", file=sys.stderr)
        return 1

    window_hours = max(1, int(round(args.loop_hours))) if args.loop_hours > 0 else 6

    while True:
        try:
            run_sync_cycle(
                base_url=base_url,
                secret=secret,
                cron_secret=cron_secret,
                scope=args.scope,
                limit=args.limit,
                dry_run=args.dry_run,
                notify_telegram=args.notify_telegram,
                window_hours=window_hours,
            )
        except Exception as exc:
            print(f"[MIX-PRO Sync] Siklus gagal: {exc}", file=sys.stderr)

        if args.loop_hours <= 0:
            break
        sleep_sec = max(60, int(args.loop_hours * 3600))
        print(f"[MIX-PRO Sync] Menunggu {args.loop_hours:g} jam sebelum siklus berikutnya (Ctrl+C untuk berhenti)...")
        try:
            time.sleep(sleep_sec)
        except KeyboardInterrupt:
            print("\n[MIX-PRO Sync] Worker dihentikan oleh pengguna.")
            break

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
