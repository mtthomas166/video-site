#!/usr/bin/env python3
"""Submit only added or changed video URLs to IndexNow.

Compares videos.json in the previous commit with the current one.
Existing unchanged videos are never submitted.
"""
import html
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

HOST = os.environ.get("SITE_HOST", "videohaty.dpdns.org")
KEY = os.environ.get("INDEXNOW_KEY", "").strip()
BEFORE_SHA = os.environ.get("BEFORE_SHA", "").strip()
WAIT_SECONDS = int(os.environ.get("INDEXNOW_WAIT_SECONDS", "600"))

def extract_embed(value):
    text = str(value or "").strip()
    match = re.search(r"<iframe[^>]*\ssrc=[\"']([^\"']+)[\"']", text, re.I)
    return match.group(1).strip() if match else text

def clean_slug(value):
    slug = str(value or "").strip().strip("/")
    if slug.lower().startswith("video/"):
        slug = slug[6:].strip("/")
    return slug

def normalize_item(item):
    if not isinstance(item, dict):
        return {}
    out = {}
    for name, value in item.items():
        if value is None:
            continue
        if isinstance(value, str):
            value = value.strip()
            if not value:
                continue
            if name == "embedUrl":
                value = extract_embed(value)
            if name == "slug":
                value = clean_slug(value)
        out[name] = value
    return out

def video_list(data):
    if isinstance(data, list):
        return [normalize_item(x) for x in data if isinstance(x, dict)]
    if isinstance(data, dict):
        for name in ("videos", "items", "data"):
            if isinstance(data.get(name), list):
                return [normalize_item(x) for x in data[name] if isinstance(x, dict)]
    return []

def identity(item):
    slug = clean_slug(item.get("slug")).lower()
    if slug:
        return "slug:" + slug
    embed = extract_embed(item.get("embedUrl")).rstrip("/")
    if embed:
        return "embed:" + embed
    title = re.sub(r"\s+", " ", str(item.get("title") or "").strip().lower())
    return "title:" + title

def diff_candidates(old_items, new_items):
    old_by_identity = {}
    for index, item in enumerate(old_items):
        old_by_identity.setdefault(identity(item), []).append((index, item))
    candidates = []
    for index, item in enumerate(new_items):
        queue = old_by_identity.get(identity(item), [])
        if queue:
            _old_index, old_item = queue.pop(0)
            if old_item != item:
                candidates.append((index, item, "changed"))
        else:
            candidates.append((index, item, "added"))
    return candidates

def sitemap_urls(xml_text):
    return [html.unescape(x).strip() for x in re.findall(r"<loc>(.*?)</loc>", xml_text, re.S | re.I)]

def find_url(index, item, urls):
    slug = clean_slug(item.get("slug"))
    if slug:
        wanted = ("/video/" + slug).lower()
        for url in urls:
            path = urllib.parse.unquote(urllib.parse.urlparse(url).path).rstrip("/")
            if path.lower() == wanted:
                return url
    prefix = "/video/%d-" % index
    for url in urls:
        path = urllib.parse.unquote(urllib.parse.urlparse(url).path)
        if path.startswith(prefix):
            return url
    return None

def fetch_text(url):
    request = urllib.request.Request(
        url,
        headers={"User-Agent": "video-site-indexnow/1.0", "Cache-Control": "no-cache"},
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.status, response.read().decode("utf-8", "replace")

def url_is_live(url):
    try:
        status, _body = fetch_text(url)
        return status == 200
    except Exception:
        return False

def key_is_live():
    try:
        status, body = fetch_text("https://%s/%s.txt" % (HOST, KEY))
        return status == 200 and body.strip() == KEY
    except Exception:
        return False

def submit(urls):
    payload = json.dumps({
        "host": HOST,
        "key": KEY,
        "keyLocation": "https://%s/%s.txt" % (HOST, KEY),
        "urlList": urls,
    }).encode("utf-8")
    for attempt in range(1, 4):
        request = urllib.request.Request(
            "https://api.indexnow.org/indexnow",
            data=payload,
            headers={"Content-Type": "application/json; charset=utf-8"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                print("IndexNow response:", response.status)
                return response.status in (200, 202)
        except urllib.error.HTTPError as error:
            body = error.read().decode("utf-8", "replace")[:500]
            print("IndexNow response:", error.code, body)
            if error.code not in (429, 500, 502, 503, 504) or attempt == 3:
                return False
        except Exception as error:
            print("IndexNow request failed:", error)
            if attempt == 3:
                return False
        time.sleep(30 * attempt)
    return False

def main():
    if not KEY:
        print("INDEXNOW_KEY is missing. Nothing submitted.")
        return 1
    if not BEFORE_SHA or set(BEFORE_SHA) == {"0"}:
        print("No previous commit to compare with. Nothing submitted.")
        return 0
    try:
        old_raw = subprocess.check_output(
            ["git", "show", BEFORE_SHA + ":videos.json"], text=True
        )
    except subprocess.CalledProcessError:
        print("Could not read previous videos.json. Nothing submitted, to avoid sending everything.")
        return 1
    with open("videos.json", "r", encoding="utf-8") as handle:
        new_raw = handle.read()
    old_items = video_list(json.loads(old_raw))
    new_items = video_list(json.loads(new_raw))
    candidates = diff_candidates(old_items, new_items)
    if not candidates:
        print("No added or changed videos. Nothing submitted.")
        return 0
    print("Added or changed videos:", len(candidates))
    for index, item, reason in candidates:
        print("-", reason, index, item.get("title") or item.get("slug") or "")
    deadline = time.time() + WAIT_SECONDS
    matched = []
    missing = candidates
    key_ok = False
    while True:
        try:
            _status, xml_text = fetch_text("https://%s/sitemap.xml" % HOST)
            urls = sitemap_urls(xml_text)
        except Exception as error:
            print("Waiting for sitemap:", error)
            urls = []
        matched = []
        missing = []
        seen = set()
        for index, item, reason in candidates:
            url = find_url(index, item, urls)
            if url:
                if url not in seen:
                    matched.append(url)
                    seen.add(url)
            else:
                missing.append((index, item, reason))
        if not key_ok:
            key_ok = key_is_live()
        if not missing and key_ok and all(url_is_live(url) for url in matched):
            break
        if time.time() >= deadline:
            break
        print("Waiting for Cloudflare deploy... matched %d/%d, key file %s" % (
            len(candidates) - len(missing), len(candidates), "ok" if key_ok else "not ready"))
        time.sleep(20)
    if not key_ok:
        print("IndexNow key file is not live yet. Nothing submitted.")
        return 1
    if not matched:
        print("New URLs did not appear in the live sitemap. Nothing submitted.")
        return 1
    print("Submitting %d URL(s) only:" % len(matched))
    for url in matched:
        print("-", url)
    ok = submit(matched)
    if missing:
        print("Warning: %d candidate(s) were not found in the sitemap." % len(missing))
        return 1
    return 0 if ok else 1

if __name__ == "__main__":
    sys.exit(main())
