#!/usr/bin/env python3
"""
Deterministic Player Data Ingestion & Validation Pipeline for IPL Auction Arena.
Sources (openly licensed & strictly verified):
1. Cricsheet IPL ball-by-ball JSON archive (Open Data Commons Attribution License - ODbL)
2. Cricsheet People Register CSV (identifier -> key_cricinfo mapping)
3. Wikidata SPARQL & Wikimedia Commons API (DOB, Wikipedia link, openly licensed portraits)

Outputs:
- server/src/seeds/verifiedPlayerProfiles.json
- server/src/seeds/verifiedPhotos.json
- client/public/players/<slug>.jpg (locally cached openly licensed portraits)
"""

import csv
import glob
import hashlib
import json
import os
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
SCRATCH = '/Users/nitin/.gemini/antigravity/brain/70a0c4c2-670a-4365-9cce-90421e260457/scratch'
IPL_DIR = os.path.join(SCRATCH, 'cricsheet_ipl')
MATCHED_JSON = os.path.join(SCRATCH, 'cricsheet_matched.json')
PUBLIC_PLAYERS_DIR = os.path.join(ROOT, 'client/public/players')
PROFILES_OUT = os.path.join(ROOT, 'server/src/seeds/verifiedPlayerProfiles.json')
PHOTOS_OUT = os.path.join(ROOT, 'server/src/seeds/verifiedPhotos.json')

os.makedirs(PUBLIC_PLAYERS_DIR, exist_ok=True)


def compute_age(dob_str, ref_date='2025-03-22'):
    if not dob_str or len(dob_str) < 10:
        return None
    try:
        dob = datetime.strptime(dob_str[:10], '%Y-%m-%d')
        ref = datetime.strptime(ref_date, '%Y-%m-%d')
        return ref.year - dob.year - ((ref.month, ref.day) < (dob.month, dob.day))
    except Exception:
        return None


def empty_bat():
    return {
        'matches': 0, 'innings': 0, 'runs': 0, 'notOuts': 0,
        'highestRuns': -1, 'highestNotOut': False, 'fifties': 0, 'hundreds': 0,
        'fours': 0, 'sixes': 0, 'ballsFaced': 0,
    }


def empty_bowl():
    return {
        'matches': 0, 'balls': 0, 'runsConceded': 0, 'wickets': 0,
        'bestWkts': 0, 'bestRuns': 999,
    }


def empty_field():
    return {'catches': 0, 'stumpings': 0, 'runOuts': 0}


def finalize_bat(b):
    if b['matches'] == 0:
        return {
            'matches': None, 'innings': None, 'runs': None, 'average': None,
            'strikeRate': None, 'highestScore': None, 'fifties': None, 'hundreds': None,
            'fours': None, 'sixes': None,
        }
    dismissals = b['innings'] - b['notOuts']
    avg = round(b['runs'] / dismissals, 2) if dismissals > 0 else (round(float(b['runs']), 2) if b['innings'] > 0 else None)
    sr = round((b['runs'] * 100.0) / b['ballsFaced'], 2) if b['ballsFaced'] > 0 else None
    hs = None
    if b['highestRuns'] >= 0:
        hs = f"{b['highestRuns']}{'*' if b['highestNotOut'] else ''}"
    return {
        'matches': b['matches'],
        'innings': b['innings'],
        'runs': b['runs'],
        'average': avg,
        'strikeRate': sr,
        'highestScore': hs,
        'fifties': b['fifties'],
        'hundreds': b['hundreds'],
        'fours': b['fours'],
        'sixes': b['sixes'],
    }


def finalize_bowl(bw):
    if bw['matches'] == 0 or bw['balls'] == 0:
        return {
            'matches': bw['matches'] if bw['matches'] > 0 else None,
            'overs': None, 'wickets': None, 'average': None,
            'economy': None, 'strikeRate': None, 'bestFigures': None,
        }
    overs_num = round((bw['balls'] // 6) + (bw['balls'] % 6) * 0.1, 1)
    true_overs = bw['balls'] / 6.0
    econ = round(bw['runsConceded'] / true_overs, 2) if true_overs > 0 else None
    avg = round(bw['runsConceded'] / bw['wickets'], 2) if bw['wickets'] > 0 else None
    sr = round(bw['balls'] / bw['wickets'], 2) if bw['wickets'] > 0 else None
    best = f"{bw['bestWkts']}/{bw['bestRuns']}" if bw['bestWkts'] > 0 else None
    return {
        'matches': bw['matches'],
        'overs': overs_num,
        'wickets': bw['wickets'],
        'average': avg,
        'economy': econ,
        'strikeRate': sr,
        'bestFigures': best,
    }


def commons_thumb_url(commons_title_or_url):
    """Resolve File:X or Special:FilePath/X to verified HTTPS upload.wikimedia.org 500px thumb + license."""
    if not commons_title_or_url:
        return None
    if 'Special:FilePath/' in commons_title_or_url:
        filename = urllib.parse.unquote(commons_title_or_url.split('Special:FilePath/')[-1])
        title = 'File:' + filename
    elif commons_title_or_url.startswith('File:'):
        title = commons_title_or_url
    else:
        title = 'File:' + commons_title_or_url

    params = urllib.parse.urlencode({
        'action': 'query',
        'titles': title,
        'prop': 'imageinfo',
        'iiprop': 'url|extmetadata|mime',
        'iiurlwidth': '500',
        'format': 'json',
    })
    url = f'https://commons.wikimedia.org/w/api.php?{params}'
    req = urllib.request.Request(url, headers={'User-Agent': 'IPLAuctionArena/1.0 (https://github.com/local/ipl-auction-arena)'})
    data = json.loads(urllib.request.urlopen(req, timeout=15).read().decode())
    pages = list(data.get('query', {}).get('pages', {}).values())
    if not pages:
        return None
    ii = (pages[0].get('imageinfo') or [{}])[0]
    thumb = ii.get('thumburl') or ii.get('url')
    mime = ii.get('mime', '')
    meta = ii.get('extmetadata', {})
    lic = (meta.get('LicenseShortName') or {}).get('value', 'Wikimedia Commons')
    artist = (meta.get('Artist') or {}).get('value', 'Wikimedia Commons Contributor')
    # Strip basic HTML tags from artist
    import re
    artist_clean = re.sub(r'<[^>]+>', '', artist).strip()[:120]
    if not thumb or not mime.startswith('image/'):
        return None
    return {'url': thumb, 'license': lic, 'artist': artist_clean, 'mime': mime}


def download_photo_with_retry(url, dest_path):
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'IPLAuctionArena/1.0 (https://github.com/local/ipl-auction-arena)'})
            with urllib.request.urlopen(req, timeout=20) as resp:
                data = resp.read()
                ctype = resp.headers.get('Content-Type', '')
                if resp.status == 200 and ctype.startswith('image/') and len(data) > 2000:
                    with open(dest_path, 'wb') as f:
                        f.write(data)
                    return True
        except urllib.error.HTTPError as he:
            if he.code == 429:
                time.sleep(2.0 * (attempt + 1))
                continue
        except Exception:
            time.sleep(1.0)
    return False


def main():
    with open(MATCHED_JSON) as f:
        matched = json.load(f)

    # Extra Commons image discovered cleanly for Abhishek Sharma
    matched['abhishek-sharma']['imageUrl'] = 'File:Abhishek Sharma.jpg'

    target_cids = {v['cricsheetId']: slug for slug, v in matched.items()}

    # 1. Parse all 1245 IPL matches from Cricsheet
    match_files = sorted(glob.glob(os.path.join(IPL_DIR, '*.json')))
    all_seasons_seen = set()

    career_bat = {s: empty_bat() for s in matched}
    career_bowl = {s: empty_bowl() for s in matched}
    career_field = {s: empty_field() for s in matched}
    seasons_played = {s: set() for s in matched}
    teams_played = {s: [] for s in matched}

    # Season-level buckets so we extract each player's latest played season OR 2024/2025 specifically
    season_bat = {s: {} for s in matched}
    season_bowl = {s: {} for s in matched}
    season_field = {s: {} for s in matched}

    for path in match_files:
        with open(path) as f:
            m = json.load(f)
        info = m.get('info', {})
        raw_season = str(info.get('season', ''))
        # Cricsheet seasons like "2007/08" -> 2008, "2020/21" -> 2020
        try:
            season_year = int(raw_season.split('/')[0])
            if '/' in raw_season and season_year == 2007:
                season_year = 2008
        except Exception:
            continue

        all_seasons_seen.add(season_year)
        people_map = info.get('registry', {}).get('people', {})
        teams_map = info.get('players', {})

        # Find which target slugs played in this match + their team
        in_match = {}
        for team_name, roster in teams_map.items():
            for pname in roster:
                cid = people_map.get(pname)
                if cid in target_cids:
                    slug = target_cids[cid]
                    in_match[pname] = slug
                    seasons_played[slug].add(season_year)
                    if team_name not in teams_played[slug]:
                        teams_played[slug].append(team_name)

        # Also check all people in registry in case substitute fielder appeared
        name_to_slug = {pname: target_cids[cid] for pname, cid in people_map.items() if cid in target_cids}
        if not name_to_slug:
            continue

        for slug in set(in_match.values()):
            career_bat[slug]['matches'] += 1
            career_bowl[slug]['matches'] += 1
            season_bat[slug].setdefault(season_year, empty_bat())['matches'] += 1
            season_bowl[slug].setdefault(season_year, empty_bowl())['matches'] += 1
            season_field[slug].setdefault(season_year, empty_field())

        # Per-match tallies for innings/not-outs/highest/50/100/best-bowling
        match_bat_runs = {}
        match_bat_out = {}
        match_bowl_wkts = {}
        match_bowl_runs = {}

        for inning in m.get('innings', []):
            for over in inning.get('overs', []):
                for deliv in over.get('deliveries', []):
                    batter = deliv.get('batter')
                    bowler = deliv.get('bowler')
                    runs = deliv.get('runs', {})
                    bat_runs = runs.get('batter', 0)
                    total_runs = runs.get('total', 0)
                    extras = deliv.get('extras', {})
                    is_wide = 'wides' in extras
                    is_noball = 'noballs' in extras
                    is_bye = 'byes' in extras or 'legbyes' in extras

                    if batter in name_to_slug:
                        bslug = name_to_slug[batter]
                        match_bat_runs[bslug] = match_bat_runs.get(bslug, 0) + bat_runs
                        if bslug not in match_bat_out:
                            match_bat_out[bslug] = False
                        sb = season_bat[bslug].setdefault(season_year, empty_bat())
                        for bucket in (career_bat[bslug], sb):
                            bucket['runs'] += bat_runs
                            if not is_wide:
                                bucket['ballsFaced'] += 1
                            if bat_runs == 4 and not deliv.get('runs', {}).get('non_boundary'):
                                bucket['fours'] += 1
                            elif bat_runs == 6 and not deliv.get('runs', {}).get('non_boundary'):
                                bucket['sixes'] += 1

                    if bowler in name_to_slug:
                        wslug = name_to_slug[bowler]
                        sbw = season_bowl[wslug].setdefault(season_year, empty_bowl())
                        conceded = total_runs - (extras.get('byes', 0) + extras.get('legbyes', 0) + extras.get('penalty', 0))
                        match_bowl_runs[wslug] = match_bowl_runs.get(wslug, 0) + conceded
                        for bucket in (career_bowl[wslug], sbw):
                            bucket['runsConceded'] += conceded
                            if not is_wide and not is_noball:
                                bucket['balls'] += 1

                    for wkt in deliv.get('wickets', []):
                        kind = wkt.get('kind', '')
                        player_out = wkt.get('player_out')
                        if player_out in name_to_slug:
                            match_bat_out[name_to_slug[player_out]] = True
                        if bowler in name_to_slug and kind not in ('run out', 'retired hurt', 'retired out', 'obstructing the field'):
                            wslug = name_to_slug[bowler]
                            match_bowl_wkts[wslug] = match_bowl_wkts.get(wslug, 0) + 1
                            career_bowl[wslug]['wickets'] += 1
                            season_bowl[wslug][season_year]['wickets'] += 1
                        for fld in wkt.get('fielders', []):
                            fname = fld.get('name')
                            if fname in name_to_slug:
                                fslug = name_to_slug[fname]
                                sfd = season_field[fslug].setdefault(season_year, empty_field())
                                for bucket in (career_field[fslug], sfd):
                                    if kind == 'caught':
                                        bucket['catches'] += 1
                                    elif kind == 'stumped':
                                        bucket['stumpings'] += 1
                                    elif kind == 'run out':
                                        bucket['runOuts'] += 1
                        if kind == 'caught and bowled' and bowler in name_to_slug:
                            fslug = name_to_slug[bowler]
                            sfd = season_field[fslug].setdefault(season_year, empty_field())
                            career_field[fslug]['catches'] += 1
                            sfd['catches'] += 1

        # Finalize match innings / milestones
        for bslug, r in match_bat_runs.items():
            not_out = not match_bat_out.get(bslug, False)
            sb = season_bat[bslug][season_year]
            for bucket in (career_bat[bslug], sb):
                bucket['innings'] += 1
                if not_out:
                    bucket['notOuts'] += 1
                if r >= 100:
                    bucket['hundreds'] += 1
                elif r >= 50:
                    bucket['fifties'] += 1
                if r > bucket['highestRuns'] or (r == bucket['highestRuns'] and not_out and not bucket['highestNotOut']):
                    bucket['highestRuns'] = r
                    bucket['highestNotOut'] = not_out

        for wslug, w in match_bowl_wkts.items():
            rc = match_bowl_runs.get(wslug, 0)
            sbw = season_bowl[wslug][season_year]
            for bucket in (career_bowl[wslug], sbw):
                if w > bucket['bestWkts'] or (w == bucket['bestWkts'] and rc < bucket['bestRuns']):
                    bucket['bestWkts'] = w
                    bucket['bestRuns'] = rc

    max_season = max(all_seasons_seen) if all_seasons_seen else 2025
    prev_target_season = 2024 if max_season >= 2025 else max_season
    print(f'Cricsheet seasons parsed: {min(all_seasons_seen)}..{max_season} ({len(match_files)} matches)')

    # 2. Download & cache openly licensed Wikimedia portraits locally into client/public/players/
    photos_manifest = {}
    profiles_out = {}
    now_iso = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')

    cached_count = 0
    for slug, info in matched.items():
        # Cache photo locally when available
        img_entry = None
        if info.get('imageUrl'):
            resolved = commons_thumb_url(info['imageUrl'])
            if resolved:
                dest_file = os.path.join(PUBLIC_PLAYERS_DIR, f'{slug}.jpg')
                if os.path.exists(dest_file) and os.path.getsize(dest_file) > 2000:
                    ok = True
                else:
                    ok = download_photo_with_retry(resolved['url'], dest_file)
                    time.sleep(0.35)
                if ok:
                    cached_count += 1
                    img_entry = {
                        'localPath': f'/players/{slug}.jpg',
                        'remoteUrl': resolved['url'],
                        'imageSource': resolved['license'],
                        'imageAttribution': resolved['artist'],
                    }
                    photos_manifest[info['name']] = {
                        'imageUrl': f'/players/{slug}.jpg',
                        'remoteUrl': resolved['url'],
                        'imageSource': resolved['license'],
                        'imageAttribution': resolved['artist'],
                    }

        # Pick most recent season stats up to max_season (prefer 2024 or latest played)
        played_years = sorted(seasons_played[slug])
        debut_season = played_years[0] if played_years else None
        latest_season = played_years[-1] if played_years else None
        prev_bat = finalize_bat(season_bat[slug][latest_season]) if latest_season and latest_season in season_bat[slug] else finalize_bat(empty_bat())
        prev_bowl = finalize_bowl(season_bowl[slug][latest_season]) if latest_season and latest_season in season_bowl[slug] else finalize_bowl(empty_bowl())

        cricinfo_id = info['keyCricinfo']
        profiles_out[slug] = {
            'uniquePlayerId': f'espn-{cricinfo_id}',
            'cricsheetId': info['cricsheetId'],
            'cricinfoId': cricinfo_id,
            'espncricinfoUrl': f'https://www.espncricinfo.com/ci/content/player/{cricinfo_id}.html',
            'wikipediaUrl': info.get('wikipediaUrl'),
            'dateOfBirth': info.get('dob'),
            'age': compute_age(info.get('dob'), '2025-03-22'),
            'iplDebutSeason': debut_season,
            'previousFranchises': teams_played[slug],
            'stats': {
                'batting': {
                    'overall': finalize_bat(career_bat[slug]),
                    'previousSeason': prev_bat,
                    'recentForm': finalize_bat(empty_bat()),
                },
                'bowling': {
                    'overall': finalize_bowl(career_bowl[slug]),
                    'previousSeason': prev_bowl,
                    'recentForm': finalize_bowl(empty_bowl()),
                },
                'fielding': career_field[slug],
                'source': f'Cricsheet IPL Ball-by-Ball (ODbL, {min(all_seasons_seen)}–{max_season}) & Wikidata/ESPNcricinfo Register',
                'seasonContext': f'IPL Career ({debut_season or "?"}–{latest_season or "?"}) | Latest Season: IPL {latest_season or "N/A"}',
                'lastUpdated': now_iso,
            },
            'imageUrl': img_entry['localPath'] if img_entry else '',
            'imageSource': img_entry['imageSource'] if img_entry else 'UNAVAILABLE',
            'imageAttribution': img_entry['imageAttribution'] if img_entry else '',
        }

    with open(PROFILES_OUT, 'w') as f:
        json.dump(profiles_out, f, indent=2)
    with open(PHOTOS_OUT, 'w') as f:
        json.dump(photos_manifest, f, indent=2)

    print(f'Wrote {len(profiles_out)} verified profiles to {PROFILES_OUT}')
    print(f'Locally cached {cached_count} verified Wikimedia Commons portraits in {PUBLIC_PLAYERS_DIR}')


if __name__ == '__main__':
    main()
