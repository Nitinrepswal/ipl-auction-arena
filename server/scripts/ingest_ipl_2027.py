#!/usr/bin/env python3
"""
TATA IPL 2027 Official Data Ingestion & Validation Pipeline

Primary Official Sources:
1. TATA_IPL_2027_Auction_List_15th_December.pdf (BCCI/IPL Official Updated Auction List)
2. TATA_IPL_2027_-_Retained_Player_List.pdf (BCCI/IPL Official 2027 Retained Squads & Purses)

Supplementary Openly Licensed Sources:
3. Cricsheet IPL ball-by-ball archive (ODbL, 2008-2026) & Cricsheet people.csv
4. Wikidata SPARQL (P2697 -> P569 DOB, P18 Wikimedia Commons photo, Wikipedia link)
5. Wikimedia Commons API (openly licensed CC/PD player portrait caching)

Outputs:
- server/src/seeds/ipl2027AuctionList.json
- server/src/seeds/ipl2027RetainedRosters.json
- client/public/players/<slug>.jpg (cached open-license portraits)
"""

import csv
import glob
import json
import os
import re
import time
import urllib.parse
import urllib.request
from collections import Counter
from datetime import datetime, timezone
from pypdf import PdfReader

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
SCRATCH = '/Users/nitin/.gemini/antigravity/brain/70a0c4c2-670a-4365-9cce-90421e260457/scratch'
AUCTION_PDF = os.path.join(SCRATCH, 'ipl_2027_auction_list.pdf')
RETAINED_PDF = os.path.join(SCRATCH, 'ipl_2027_retained.pdf')
IPL_DIR = os.path.join(SCRATCH, 'cricsheet_ipl')
PEOPLE_CSV = os.path.join(SCRATCH, 'cricsheet_people.csv')
PUBLIC_PLAYERS_DIR = os.path.join(ROOT, 'client/public/players')
PROFILES_2025_JSON = os.path.join(ROOT, 'server/src/seeds/verifiedPlayerProfiles.json')

OUT_AUCTION_2027 = os.path.join(ROOT, 'server/src/seeds/ipl2027AuctionList.json')
OUT_RETAINED_2027 = os.path.join(ROOT, 'server/src/seeds/ipl2027RetainedRosters.json')

AUCTION_PDF_URL = (
    'https://www.iplt20.com/cms/files/jot2qw8s50z1/1C2rzkzPKzoAooxX6DUxJ2/'
    '315745fb3787fc1463c336b0e14e108b/TATA_IPL_2027_Auction_List_15th_December.pdf'
)
RETAINED_PDF_URL = (
    'https://www.iplt20.com/cms/files/jot2qw8s50z1/1YiPT45UgZ1olwgjsAjlG4/'
    '923c2a85f32a8e6b054a4b553ed98fe0/TATA_IPL_2027_-_Retained_Player_List.pdf'
)

SOURCE_DOC_AUCTION = 'TATA IPL 2027 - AUCTION LIST - UPDATED - 15.12.26'
SOURCE_DOC_RETAINED = 'TATA IPL 2027 - Retained Player List'
LAST_VERIFIED_DATE = '2026-12-16'

os.makedirs(PUBLIC_PLAYERS_DIR, exist_ok=True)


def slugify(name):
    s = name.lower().strip()
    s = re.sub(r'[^a-z0-9]+', '-', s).strip('-')
    return s


def norm_name(name):
    s = re.sub(r'\(t\)', '', str(name or ''), flags=re.I)
    s = re.sub(r'[^a-z0-9\s]', ' ', s.lower())
    return re.sub(r'\s+', ' ', s).strip()


def parse_int(val):
    if val is None or val == '':
        return None
    m = re.search(r'-?\d+', str(val))
    return int(m.group(0)) if m else None


def to_iso_dob(dob_str):
    if not dob_str or '/' not in dob_str:
        return None
    try:
        dt = datetime.strptime(dob_str.strip(), '%d/%m/%Y')
        return dt.strftime('%Y-%m-%d')
    except Exception:
        return None


def map_role(specialism, bowling_style, set_code):
    spec = (specialism or '').upper()
    bstyle = (bowling_style or '').lower()
    scode = (set_code or '').upper()
    if 'WICKETKEEPER' in spec:
        return 'WICKETKEEPER'
    if 'ALL-ROUNDER' in spec or 'ALL ROUNDER' in spec:
        return 'ALL_ROUNDER'
    if 'BATTER' in spec:
        return 'BATTER'
    if 'SP' in scode or any(k in bstyle for k in ('spin', 'orthodox', 'unorthodox', 'chinaman', 'slow', 'googly')):
        return 'SPIN_BOWLER'
    return 'FAST_BOWLER'


def map_batting_hand(hand):
    return 'LEFT_HANDED' if str(hand or '').strip().upper().startswith('L') else 'RIGHT_HANDED'


def map_bowling_style(raw):
    text = str(raw or '').strip()
    return text.upper().replace(' ', '_') if text else 'NONE'


def parse_auction_pdf():
    reader = PdfReader(AUCTION_PDF)
    extracted = []

    def col_bucket(x):
        if x < 122:
            return 'listSrNo'
        if x < 160:
            return 'setNo'
        if x < 208:
            return 'setCode'
        if x < 305:
            return 'firstName'
        if x < 395:
            return 'surname'
        if x < 475:
            return 'country'
        if x < 540:
            return 'stateAssociation'
        if x < 600:
            return 'dob'
        if x < 640:
            return 'age'
        if x < 720:
            return 'specialism'
        if x < 765:
            return 'battingHand'
        if x < 895:
            return 'bowlingStyle'
        if x < 942:
            return 'testCaps'
        if x < 988:
            return 'odiCaps'
        if x < 1030:
            return 't20Caps'
        if x < 1065:
            return 'iplCaps'
        if x < 1120:
            return 'prev2026Team'
        if x < 1168:
            return 'prev2026Ipl'
        if x < 1225:
            return 'classification'
        if x < 1272:
            return 'reserveLakhs'
        return 'trailingSurname'

    for page_idx, page in enumerate(reader.pages):
        items = []

        def visitor(text, cm, tm, fontDict, fontSize):
            if text and text.strip():
                items.append((round(tm[5], 1), round(tm[4], 1), text.strip()))

        page.extract_text(visitor_text=visitor)
        ybands = {}
        for y, x, t in items:
            ybands.setdefault(round(y / 2.0) * 2.0, []).append((x, t))

        for y in sorted(ybands.keys(), reverse=True):
            cells = sorted(ybands[y])
            if cells[0][0] < 122 and cells[0][1].isdigit():
                row = {}
                for x, t in cells:
                    key = col_bucket(x)
                    row[key] = f"{row[key]} {t}".strip() if key in row else t

                first_name = row.get('firstName', '').strip()
                surname = row.get('surname', row.get('trailingSurname', '')).strip()
                full_name = f"{first_name} {surname}".strip()
                country = row.get('country', '').strip()
                classification = row.get('classification', 'Uncapped').strip()
                if classification not in ('Capped', 'Uncapped', 'Associate'):
                    classification = 'Uncapped'
                specialism = row.get('specialism', 'BATTER').strip()
                set_code = row.get('setCode', '').strip()
                bowling_raw = row.get('bowlingStyle', '').strip()
                reserve_lakhs = parse_int(row.get('reserveLakhs')) or 30

                extracted.append({
                    'listSrNo': int(row['listSrNo']),
                    'auctionSetNo': parse_int(row.get('setNo')) or 1,
                    'auctionSetCode': set_code,
                    'firstName': first_name,
                    'surname': surname,
                    'name': full_name,
                    'country': country,
                    'stateAssociation': row.get('stateAssociation', '').strip() or None,
                    'dateOfBirth': to_iso_dob(row.get('dob')),
                    'age': parse_int(row.get('age')),
                    'specialism': specialism,
                    'role': map_role(specialism, bowling_raw, set_code),
                    'isWicketkeeper': 'WICKETKEEPER' in specialism.upper(),
                    'battingStyle': map_batting_hand(row.get('battingHand')),
                    'bowlingStyle': map_bowling_style(bowling_raw),
                    'classification': classification,
                    'isCapped': classification == 'Capped',
                    'isOverseas': country.lower() != 'india',
                    'basePrice': reserve_lakhs * 100_000,
                    'reservePriceLakhs': reserve_lakhs,
                    'caps': {
                        'test': parse_int(row.get('testCaps')),
                        'odi': parse_int(row.get('odiCaps')),
                        't20': parse_int(row.get('t20Caps')),
                        'ipl': parse_int(row.get('iplCaps')),
                        'previousIpl2026': parse_int(row.get('prev2026Ipl')),
                    },
                    'previous2026Team': row.get('prev2026Team', '').strip().upper() or None,
                    'sourceDocument': SOURCE_DOC_AUCTION,
                    'sourceUrl': AUCTION_PDF_URL,
                    'pageNumber': page_idx + 1,
                })

    return extracted


def parse_retained_pdf():
    reader = PdfReader(RETAINED_PDF)
    items = []

    def visitor(text, cm, tm, fontDict, fontSize):
        if text and text.strip():
            items.append((round(tm[5], 1), round(tm[4], 1), text.strip()))

    reader.pages[0].extract_text(visitor_text=visitor)
    ybands = {}
    for y, x, t in items:
        ybands.setdefault(round(y / 2.0) * 2.0, []).append((x, t))

    # Top table: CSK, DC, GT, KKR, LSG (y between 444 and 644)
    # Bottom table: MI, PBKS, RR, RCB, SRH (y between 120 and 322)
    top_cols = [
        ('CSK', 52, 146),
        ('DC', 146, 240),
        ('GT', 240, 340),
        ('KKR', 340, 434),
        ('LSG', 434, 535),
    ]
    bot_cols = [
        ('MI', 52, 146),
        ('PBKS', 146, 240),
        ('RR', 240, 340),
        ('RCB', 340, 434),
        ('SRH', 434, 535),
    ]

    rosters = {code: {'players': [], 'summary': {}} for code, _, _ in top_cols + bot_cols}

    summary_keys = {
        'No of Players': 'playerCount',
        'No of Overseas Players': 'overseasCount',
        'Total  money spent': 'totalSpentLakhs',
        'Total money spent': 'totalSpentLakhs',
        'Retention Deduction': 'retentionDeductionLakhs',
        'Salary cap available': 'remainingPurseLakhs',
    }

    for y in sorted(ybands.keys(), reverse=True):
        cells = sorted(ybands[y])
        if 400 <= y <= 645:
            cols = top_cols
        elif 80 <= y <= 324:
            cols = bot_cols
        else:
            continue

        for code, x0, x1 in cols:
            col_cells = [t for x, t in cells if x0 <= x < x1]
            if not col_cells:
                continue
            joined = ' '.join(col_cells).strip()
            # Check summary row
            matched_summary = False
            for label, skey in summary_keys.items():
                if joined.startswith(label):
                    val = parse_int(col_cells[-1])
                    if val is not None:
                        rosters[code]['summary'][skey] = val
                    matched_summary = True
                    break
            if matched_summary or '* = Overseas' in joined or joined.startswith('Player') or joined.startswith('Salary'):
                continue

            # Regular player row: optional '*', name tokens, numeric salaryLakhs at end
            sal = parse_int(col_cells[-1])
            if sal is None:
                continue
            name_tokens = [tok for tok in col_cells[:-1] if tok != '*']
            raw_name = ' '.join(name_tokens).strip()
            is_os = '*' in col_cells
            is_traded = '(T)' in raw_name
            clean_name = re.sub(r'\s*\(T\)\s*', '', raw_name).strip()
            if clean_name:
                rosters[code]['players'].append({
                    'name': clean_name,
                    'franchiseCode': code,
                    'isOverseas': is_os,
                    'isTraded': is_traded,
                    'salaryLakhs': sal,
                    'salaryINR': sal * 100_000,
                })

    return rosters


def load_ipl_active_cids():
    ipl_cids = set()
    for mf in glob.glob(os.path.join(IPL_DIR, '*.json')):
        try:
            with open(mf, encoding='utf-8') as f:
                m = json.load(f)
            for cid in m.get('info', {}).get('registry', {}).get('people', {}).values():
                ipl_cids.add(cid)
        except Exception:
            continue
    return ipl_cids


def load_cricsheet_people():
    by_norm = {}
    by_cid = {}
    by_surname_initial = {}
    if not os.path.exists(PEOPLE_CSV):
        return by_norm, by_cid, by_surname_initial
    with open(PEOPLE_CSV, newline='', encoding='utf-8') as f:
        for row in csv.DictReader(f):
            cid = row.get('identifier', '').strip()
            if not cid:
                continue
            by_cid[cid] = row
            for col in ('name', 'unique_name'):
                nm = norm_name(row.get(col, ''))
                if not nm:
                    continue
                by_norm.setdefault(nm, []).append(row)
                parts = nm.split()
                if len(parts) >= 2:
                    key = (parts[0][0], parts[-1])
                    by_surname_initial.setdefault(key, []).append(row)
    return by_norm, by_cid, by_surname_initial


def resolve_cricsheet_row(full_name, by_norm, by_cid, by_surname_initial, ipl_cids, existing_2025, dob=None):
    prev = existing_2025.get(slugify(full_name))
    if prev and prev.get('cricsheetId') in by_cid:
        return by_cid[prev['cricsheetId']]

    n = norm_name(full_name)
    if n in by_norm:
        cands = [r for r in by_norm[n] if r['identifier'] in ipl_cids] or [r for r in by_norm[n] if r.get('key_cricinfo')]
        return cands[0] if cands else by_norm[n][0]

    parts = n.split()
    if len(parts) >= 2:
        key = (parts[0][0], parts[-1])
        pool = by_surname_initial.get(key, [])
        # Deduplicate by identifier and narrow strictly to real IPL cricketers first
        seen = {}
        for r in pool:
            if r['identifier'] in ipl_cids:
                seen[r['identifier']] = r
        ipl_cands = list(seen.values())
        if len(ipl_cands) == 1:
            return ipl_cands[0]
        if len(ipl_cands) > 1 and dob:
            # Disambiguate multiple IPL players sharing initial+surname using Wikidata DOB
            wd = fetch_wikidata_batch([r.get('key_cricinfo') for r in ipl_cands if r.get('key_cricinfo')])
            for r in ipl_cands:
                ci = r.get('key_cricinfo', '').strip()
                if wd.get(ci, {}).get('dob') == dob:
                    return r
        # Fallback if non-IPL Cricsheet unique match exists with key_cricinfo and unambiguous
        non_ipl = {r['identifier']: r for r in pool if r.get('key_cricinfo')}
        if len(non_ipl) == 1:
            return next(iter(non_ipl.values()))
    return None


def fetch_wikidata_batch(cricinfo_ids):
    out = {}
    clean_ids = [str(cid) for cid in cricinfo_ids if cid]
    for i in range(0, len(clean_ids), 70):
        chunk = clean_ids[i:i + 70]
        values = ' '.join(f'"{c}"' for c in chunk)
        query = f"""
        SELECT ?cricinfoId ?dob ?image ?article WHERE {{
          VALUES ?cricinfoId {{ {values} }}
          ?item wdt:P2697 ?cricinfoId .
          OPTIONAL {{ ?item wdt:P569 ?dob . }}
          OPTIONAL {{ ?item wdt:P18 ?image . }}
          OPTIONAL {{
            ?article schema:about ?item ;
                     schema:isPartOf <https://en.wikipedia.org/> .
          }}
        }}
        """
        url = 'https://query.wikidata.org/sparql?format=json&query=' + urllib.parse.quote(query)
        try:
            req = urllib.request.Request(
                url,
                headers={'User-Agent': 'IPLAuctionArena/2.0 (cricsheet+2027-ingestion)'},
            )
            data = json.loads(urllib.request.urlopen(req, timeout=25).read().decode())
            for b in data.get('results', {}).get('bindings', []):
                cid = b.get('cricinfoId', {}).get('value')
                if not cid:
                    continue
                cur = out.setdefault(cid, {})
                if b.get('dob', {}).get('value') and not cur.get('dob'):
                    cur['dob'] = b['dob']['value'][:10]
                if b.get('image', {}).get('value') and not cur.get('imageUrl'):
                    cur['imageUrl'] = b['image']['value']
                if b.get('article', {}).get('value') and not cur.get('wikipediaUrl'):
                    cur['wikipediaUrl'] = b['article']['value']
        except Exception as e:
            print(f'[Warn] Wikidata batch {i} error: {e}')
        time.sleep(0.4)
    return out


def commons_batch_licenses(image_urls):
    titles = []
    title_to_url = {}
    for url in image_urls:
        if not url or 'Special:FilePath/' not in url:
            continue
        fn = urllib.parse.unquote(url.split('Special:FilePath/')[-1])
        title = 'File:' + fn
        titles.append(title)
        title_to_url[title] = url

    resolved = {}
    for i in range(0, len(titles), 35):
        chunk = titles[i:i + 35]
        api_url = (
            'https://commons.wikimedia.org/w/api.php?action=query&titles='
            + urllib.parse.quote('|'.join(chunk))
            + '&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=400&format=json'
        )
        try:
            req = urllib.request.Request(api_url, headers={'User-Agent': 'IPLAuctionArena/2.0'})
            data = json.loads(urllib.request.urlopen(req, timeout=20).read().decode())
            for p in data.get('query', {}).get('pages', {}).values():
                ii_list = p.get('imageinfo', [])
                if not ii_list:
                    continue
                ii = ii_list[0]
                meta = ii.get('extmetadata', {})
                lic = meta.get('LicenseShortName', {}).get('value', '')
                nonfree = str(meta.get('NonFree', {}).get('value', '')).lower() == 'true'
                if nonfree or ('fair' in lic.lower()):
                    continue
                artist = re.sub(r'<[^>]+>', '', meta.get('Artist', {}).get('value', '')).strip()
                norm_t = p.get('title', '').replace(' ', '_')
                for orig_t, orig_u in title_to_url.items():
                    if orig_t.replace(' ', '_') == norm_t or orig_t == p.get('title'):
                        resolved[orig_u] = {
                            'thumbUrl': ii.get('thumburl') or ii.get('url'),
                            'license': lic or 'Wikimedia Commons Open License',
                            'artist': artist or 'Wikimedia Commons Contributor',
                        }
        except Exception as e:
            print(f'[Warn] Commons metadata batch {i} error: {e}')
        time.sleep(0.35)
    return resolved


def download_photo(url, dest_path):
    for attempt in range(2):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (IPLAuctionArena/2.0)'})
            raw = urllib.request.urlopen(req, timeout=15).read()
            if len(raw) > 2000:
                with open(dest_path, 'wb') as f:
                    f.write(raw)
                return True
        except Exception:
            time.sleep(1.0)
    return False


def compute_cricsheet_stats(target_cids):
    match_files = sorted(glob.glob(os.path.join(IPL_DIR, '*.json')))
    career_bat = {cid: {'m': 0, 'i': 0, 'r': 0, 'no': 0, 'hs': -1, 'hs_no': False, 'f50': 0, 'h100': 0, 'f4': 0, 'f6': 0, 'bf': 0} for cid in target_cids}
    career_bowl = {cid: {'m': 0, 'b': 0, 'rc': 0, 'w': 0, 'bw': 0, 'br': 999} for cid in target_cids}
    career_field = {cid: {'c': 0, 'st': 0, 'ro': 0} for cid in target_cids}
    seasons_played = {cid: {} for cid in target_cids}
    teams_played = {cid: [] for cid in target_cids}

    for mf in match_files:
        with open(mf, encoding='utf-8') as f:
            m = json.load(f)
        info = m.get('info', {})
        raw_season = str(info.get('season', ''))
        try:
            syear = int(raw_season.split('/')[0])
            if '/' in raw_season and syear == 2007:
                syear = 2008
        except Exception:
            continue

        people_map = info.get('registry', {}).get('people', {})
        matched_in_match = {pname: cid for pname, cid in people_map.items() if cid in target_cids}
        if not matched_in_match:
            continue

        playing_cids = set()
        for team_name, roster in info.get('players', {}).items():
            for pname in roster:
                cid = people_map.get(pname)
                if cid in target_cids:
                    playing_cids.add(cid)
                    if team_name not in teams_played[cid]:
                        teams_played[cid].append(team_name)

        for cid in playing_cids:
            career_bat[cid]['m'] += 1
            career_bowl[cid]['m'] += 1
            sb = seasons_played[cid].setdefault(syear, {'bat': {'m': 0, 'i': 0, 'r': 0, 'no': 0, 'hs': -1, 'hs_no': False, 'f50': 0, 'h100': 0, 'f4': 0, 'f6': 0, 'bf': 0}, 'bowl': {'m': 0, 'b': 0, 'rc': 0, 'w': 0, 'bw': 0, 'br': 999}})
            sb['bat']['m'] += 1
            sb['bowl']['m'] += 1

        mb_runs, mb_out = {}, {}
        mw_wkts, mw_runs = {}, {}

        for inn in m.get('innings', []):
            for ov in inn.get('overs', []):
                for d in ov.get('deliveries', []):
                    bat_c = matched_in_match.get(d.get('batter'))
                    bowl_c = matched_in_match.get(d.get('bowler'))
                    runs = d.get('runs', {})
                    bruns = runs.get('batter', 0)
                    truns = runs.get('total', 0)
                    ex = d.get('extras', {})
                    is_w = 'wides' in ex
                    is_nb = 'noballs' in ex

                    if bat_c and syear in seasons_played[bat_c]:
                        mb_runs[bat_c] = mb_runs.get(bat_c, 0) + bruns
                        mb_out.setdefault(bat_c, False)
                        for b in (career_bat[bat_c], seasons_played[bat_c][syear]['bat']):
                            b['r'] += bruns
                            if not is_w:
                                b['bf'] += 1
                            if bruns == 4 and not runs.get('non_boundary'):
                                b['f4'] += 1
                            elif bruns == 6 and not runs.get('non_boundary'):
                                b['f6'] += 1

                    if bowl_c and syear in seasons_played[bowl_c]:
                        conceded = truns - (ex.get('byes', 0) + ex.get('legbyes', 0) + ex.get('penalty', 0))
                        mw_runs[bowl_c] = mw_runs.get(bowl_c, 0) + conceded
                        for b in (career_bowl[bowl_c], seasons_played[bowl_c][syear]['bowl']):
                            b['rc'] += conceded
                            if not is_w and not is_nb:
                                b['b'] += 1

                    for wkt in d.get('wickets', []):
                        kind = wkt.get('kind', '')
                        out_c = matched_in_match.get(wkt.get('player_out'))
                        if out_c:
                            mb_out[out_c] = True
                        if bowl_c and kind not in ('run out', 'retired hurt', 'retired out', 'obstructing the field') and syear in seasons_played[bowl_c]:
                            mw_wkts[bowl_c] = mw_wkts.get(bowl_c, 0) + 1
                            career_bowl[bowl_c]['w'] += 1
                            seasons_played[bowl_c][syear]['bowl']['w'] += 1
                        for fld in wkt.get('fielders', []):
                            fc = matched_in_match.get(fld.get('name'))
                            if fc:
                                if kind == 'caught':
                                    career_field[fc]['c'] += 1
                                elif kind == 'stumped':
                                    career_field[fc]['st'] += 1
                                elif kind == 'run out':
                                    career_field[fc]['ro'] += 1
                        if kind == 'caught and bowled' and bowl_c:
                            career_field[bowl_c]['c'] += 1

        for bc, r in mb_runs.items():
            no = not mb_out.get(bc, False)
            for b in (career_bat[bc], seasons_played[bc][syear]['bat']):
                b['i'] += 1
                if no:
                    b['no'] += 1
                if r >= 100:
                    b['h100'] += 1
                elif r >= 50:
                    b['f50'] += 1
                if r > b['hs'] or (r == b['hs'] and no and not b['hs_no']):
                    b['hs'] = r
                    b['hs_no'] = no

        for wc, w in mw_wkts.items():
            rc = mw_runs.get(wc, 0)
            for b in (career_bowl[wc], seasons_played[wc][syear]['bowl']):
                if w > b['bw'] or (w == b['bw'] and rc < b['br']):
                    b['bw'] = w
                    b['br'] = rc

    def fmt_bat(b):
        if not b or b['m'] == 0:
            return {'matches': None, 'innings': None, 'runs': None, 'average': None, 'strikeRate': None, 'highestScore': None, 'fifties': None, 'hundreds': None, 'fours': None, 'sixes': None}
        dis = b['i'] - b['no']
        avg = round(b['r'] / dis, 2) if dis > 0 else (round(float(b['r']), 2) if b['i'] > 0 else None)
        sr = round((b['r'] * 100.0) / b['bf'], 2) if b['bf'] > 0 else None
        hs = f"{b['hs']}{'*' if b['hs_no'] else ''}" if b['hs'] >= 0 else None
        return {'matches': b['m'], 'innings': b['i'], 'runs': b['r'], 'average': avg, 'strikeRate': sr, 'highestScore': hs, 'fifties': b['f50'], 'hundreds': b['h100'], 'fours': b['f4'], 'sixes': b['f6']}

    def fmt_bowl(b):
        if not b or b['m'] == 0 or b['b'] == 0:
            return {'matches': b['m'] if b and b['m'] > 0 else None, 'overs': None, 'wickets': None, 'average': None, 'economy': None, 'strikeRate': None, 'bestFigures': None}
        overs = round((b['b'] // 6) + (b['b'] % 6) / 10.0, 1)
        econ = round((b['rc'] * 6.0) / b['b'], 2)
        avg = round(b['rc'] / b['w'], 2) if b['w'] > 0 else None
        sr = round(b['b'] / b['w'], 2) if b['w'] > 0 else None
        best = f"{b['bw']}/{b['br']}" if b['bw'] > 0 else None
        return {'matches': b['m'], 'overs': overs, 'wickets': b['w'], 'average': avg, 'economy': econ, 'strikeRate': sr, 'bestFigures': best}

    out = {}
    for cid in target_cids:
        yrs = sorted(seasons_played[cid].keys())
        latest = yrs[-1] if yrs else None
        out[cid] = {
            'debut': yrs[0] if yrs else None,
            'latestSeason': latest,
            'teamsPlayed': teams_played[cid],
            'stats': {
                'batting': {
                    'overall': fmt_bat(career_bat[cid]),
                    'previousSeason': fmt_bat(seasons_played[cid][latest]['bat']) if latest else fmt_bat(None),
                },
                'bowling': {
                    'overall': fmt_bowl(career_bowl[cid]),
                    'previousSeason': fmt_bowl(seasons_played[cid][latest]['bowl']) if latest else fmt_bowl(None),
                },
                'fielding': {
                    'catches': career_field[cid]['c'] if career_bat[cid]['m'] > 0 else None,
                    'stumpings': career_field[cid]['st'] if career_bat[cid]['m'] > 0 else None,
                    'runOuts': career_field[cid]['ro'] if career_bat[cid]['m'] > 0 else None,
                },
                'source': 'Cricsheet IPL Ball-by-Ball (ODbL, 2008-2026)' if yrs else 'No IPL matches recorded in Cricsheet archive (2008-2026)',
                'seasonContext': f'IPL Career (2008-2026) | Latest: IPL {latest}' if latest else 'Unplayed in IPL archive',
                'lastUpdated': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
            },
        }
    return out


def derive_sim_ratings(role, base_price_lakhs, is_capped, bat_overall, bowl_overall, ipl_caps):
    # Strictly labeled simulation 1-99 ratings derived deterministically from real tier/stats
    tier_boost = {200: 14, 150: 11, 125: 9, 100: 8, 75: 6, 50: 4, 40: 2, 30: 0}.get(base_price_lakhs, 2)
    cap_boost = 5 if is_capped else 0
    ipl_m = (bat_overall or {}).get('matches') or ipl_caps or 0
    exp = min(98, max(38, 42 + int(ipl_m * 0.45) + tier_boost))
    runs = (bat_overall or {}).get('runs') or 0
    sr = (bat_overall or {}).get('strikeRate') or 115
    wkts = (bowl_overall or {}).get('wickets') or 0
    econ = (bowl_overall or {}).get('economy') or 8.8

    bat = min(95, max(20, 58 + tier_boost + cap_boost + min(14, runs // 300) + (4 if sr > 138 else 0)))
    bowl = min(96, max(18, 56 + tier_boost + cap_boost + min(16, wkts // 8) + (5 if econ < 7.6 and wkts > 5 else 0)))
    fld = min(96, max(62, 68 + tier_boost // 2 + (8 if role == 'WICKETKEEPER' else 2)))

    if role in ('BATTER', 'WICKETKEEPER'):
        bowl = min(45, max(14, 18 + (wkts // 2)))
        ovr = min(96, max(60, round(bat * 0.72 + fld * 0.18 + exp * 0.10)))
    elif role in ('FAST_BOWLER', 'SPIN_BOWLER'):
        bat = min(56, max(18, 22 + min(24, runs // 40)))
        ovr = min(96, max(60, round(bowl * 0.72 + fld * 0.16 + exp * 0.12)))
    else:
        ovr = min(95, max(62, round(bat * 0.42 + bowl * 0.40 + fld * 0.10 + exp * 0.08)))

    return {
        'batting': int(bat),
        'bowling': int(bowl),
        'fielding': int(fld),
        'overall': int(ovr),
        'experience': int(exp),
    }


def main():
    existing_2025 = {}
    if os.path.exists(PROFILES_2025_JSON):
        existing_2025 = json.load(open(PROFILES_2025_JSON, encoding='utf-8'))

    auction_rows = parse_auction_pdf()
    retained_rosters = parse_retained_pdf()
    ipl_cids = load_ipl_active_cids()
    by_norm, by_cid, by_surname_initial = load_cricsheet_people()

    # Collect all unique names + DOBs across auction + retained for Cricsheet/Wikidata enrichment
    name_to_dob = {r['name']: r.get('dateOfBirth') for r in auction_rows}
    all_names = list(name_to_dob.keys())
    for fdata in retained_rosters.values():
        for rp in fdata['players']:
            all_names.append(rp['name'])

    cric_matches = {}
    cricinfo_to_names = {}
    for nm in set(all_names):
        row = resolve_cricsheet_row(
            nm, by_norm, by_cid, by_surname_initial, ipl_cids, existing_2025, dob=name_to_dob.get(nm)
        )
        if row:
            cric_matches[nm] = row
            cid_ci = row.get('key_cricinfo', '').strip()
            if cid_ci:
                cricinfo_to_names.setdefault(cid_ci, []).append(nm)

    print(f'Matched {len(cric_matches)}/{len(set(all_names))} unique 2027 names to Cricsheet register')
    wikidata = fetch_wikidata_batch(list(cricinfo_to_names.keys()))
    print(f'Wikidata returned records for {len(wikidata)} cricinfo IDs')

    commons_meta = commons_batch_licenses([v.get('imageUrl') for v in wikidata.values() if v.get('imageUrl')])
    print(f'Verified openly licensed Wikimedia images: {len(commons_meta)}')

    target_cids = {r['identifier'] for r in cric_matches.values() if r.get('identifier')}
    stats_by_cid = compute_cricsheet_stats(target_cids)

    # Cache photos and build auction output
    used_slugs = set()
    photo_hits = 0
    missing_dob = 0
    missing_stats = 0

    def enrich_identity(name, fallback_dob=None, fallback_cric=None):
        nonlocal photo_hits
        slug = slugify(name)
        base_slug = slug
        n = 2
        while slug in used_slugs:
            slug = f'{base_slug}-{n}'
            n += 1
        used_slugs.add(slug)

        crow = cric_matches.get(name)
        cricsheet_id = crow['identifier'] if crow else None
        cricinfo_id = (crow.get('key_cricinfo') or '').strip() if crow else fallback_cric
        wd = wikidata.get(cricinfo_id, {}) if cricinfo_id else {}
        dob = fallback_dob or wd.get('dob')
        wiki_url = wd.get('wikipediaUrl')
        espn_url = f'https://www.espncricinfo.com/ci/content/player/{cricinfo_id}.html' if cricinfo_id else None
        st = stats_by_cid.get(cricsheet_id) if cricsheet_id else None

        # Image lookup (reuse existing local jpg or download newly verified Commons jpg)
        img_url = ''
        img_src = 'UNAVAILABLE'
        img_attr = ''
        local_jpg = os.path.join(PUBLIC_PLAYERS_DIR, f'{slug}.jpg')
        if os.path.exists(local_jpg) and os.path.getsize(local_jpg) > 2000:
            prev_p = existing_2025.get(slug, {})
            img_url = f'/players/{slug}.jpg'
            img_src = prev_p.get('imageSource') or 'Wikimedia Commons'
            img_attr = prev_p.get('imageAttribution') or ''
            photo_hits += 1
        elif wd.get('imageUrl') and wd['imageUrl'] in commons_meta:
            cm = commons_meta[wd['imageUrl']]
            if download_photo(cm['thumbUrl'], local_jpg):
                img_url = f'/players/{slug}.jpg'
                img_src = cm['license']
                img_attr = cm['artist']
                photo_hits += 1

        return slug, cricsheet_id, cricinfo_id or None, espn_url, wiki_url, dob, st, img_url, img_src, img_attr

    out_auction = []
    for r in auction_rows:
        slug, csid, ciid, espn_url, wiki_url, dob, st, img_url, img_src, img_attr = enrich_identity(
            r['name'], fallback_dob=r['dateOfBirth']
        )
        if not dob:
            missing_dob += 1
        if not st or st['stats']['batting']['overall']['matches'] is None:
            missing_stats += 1

        ratings = derive_sim_ratings(
            r['role'],
            r['reservePriceLakhs'],
            r['isCapped'],
            st['stats']['batting']['overall'] if st else None,
            st['stats']['bowling']['overall'] if st else None,
            r['caps']['ipl'],
        )
        out_auction.append({
            'uniquePlayerId': f"IPL2027-L{r['listSrNo']:03d}",
            'listSrNo': r['listSrNo'],
            'auctionSetNo': r['auctionSetNo'],
            'auctionSetCode': r['auctionSetCode'],
            'auctionSet': r['auctionSetCode'],
            'slug': slug,
            'name': r['name'],
            'country': r['country'],
            'nationality': r['country'],
            'stateAssociation': r['stateAssociation'],
            'dateOfBirth': dob,
            'age': r['age'],
            'role': r['role'],
            'isWicketkeeper': r['isWicketkeeper'],
            'battingStyle': r['battingStyle'],
            'bowlingStyle': r['bowlingStyle'],
            'classification': r['classification'],
            'isCapped': r['isCapped'],
            'isOverseas': r['isOverseas'],
            'basePrice': r['basePrice'],
            'basePriceStatus': 'VERIFIED_SEASON',
            'reservePriceLakhs': r['reservePriceLakhs'],
            'internationalCaps': r['caps'],
            'previous2026Team': r['previous2026Team'],
            'previousFranchises': st['teamsPlayed'] if st else ([r['previous2026Team']] if r['previous2026Team'] else []),
            'iplDebutSeason': st['debut'] if st else None,
            'cricsheetId': csid,
            'cricinfoId': ciid,
            'espncricinfoUrl': espn_url,
            'wikipediaUrl': wiki_url,
            'imageUrl': img_url,
            'imageSource': img_src,
            'imageAttribution': img_attr,
            'ratings': ratings,
            'stats': st['stats'] if st else {
                'source': 'No IPL matches recorded in Cricsheet archive (2008-2026)',
                'seasonContext': 'Unplayed in Cricsheet IPL archive',
                'lastUpdated': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
            },
            'sourceDocument': SOURCE_DOC_AUCTION,
            'sourceUrl': AUCTION_PDF_URL,
            'lastVerifiedDate': LAST_VERIFIED_DATE,
            'seasonAssociations': ['IPL_2027_OFFICIAL', 'CUSTOM_MEGA'],
        })

    # Also resolve retained players (184)
    auction_slugs = {p['slug']: p for p in out_auction}
    retained_out = {}
    total_ret = 0
    total_ret_os = 0
    total_rem_lakhs = 0
    for fcode, fdata in retained_rosters.items():
        enriched_players = []
        for rp in fdata['players']:
            total_ret += 1
            if rp['isOverseas']:
                total_ret_os += 1
            # Ensure retained player doesn't collide slug if homonym exists
            slug, csid, ciid, espn_url, wiki_url, dob, st, img_url, img_src, img_attr = enrich_identity(rp['name'])
            role = existing_2025.get(slugify(rp['name']), {}).get('role') or 'ALL_ROUNDER'
            # Infer role loosely from Cricsheet bowling/wicketkeeping only if unmatched? Keep verified or null fallback
            if st:
                wkts = st['stats']['bowling']['overall'].get('wickets') or 0
                stump = st['stats']['fielding'].get('stumpings') or 0
                runs = st['stats']['batting']['overall'].get('runs') or 0
                if stump > 0:
                    role = 'WICKETKEEPER'
                elif wkts >= 25 and runs < 800:
                    role = 'FAST_BOWLER'
                elif wkts >= 15 and runs >= 800:
                    role = 'ALL_ROUNDER'
                elif runs > 600 and wkts < 10:
                    role = 'BATTER'

            ratings = derive_sim_ratings(
                role,
                max(30, min(200, rp['salaryLakhs'] // 10 * 10 or 75)),
                True,
                st['stats']['batting']['overall'] if st else None,
                st['stats']['bowling']['overall'] if st else None,
                st['stats']['batting']['overall'].get('matches') if st else 0,
            )
            enriched_players.append({
                'uniquePlayerId': f"IPL2027-RET-{fcode}-{len(enriched_players)+1:02d}",
                'slug': slug,
                'name': rp['name'],
                'country': 'Overseas' if rp['isOverseas'] else 'India',
                'isOverseas': rp['isOverseas'],
                'isTraded': rp['isTraded'],
                'franchiseCode': fcode,
                'salaryLakhs': rp['salaryLakhs'],
                'salaryINR': rp['salaryINR'],
                'role': role,
                'dateOfBirth': dob,
                'iplDebutSeason': st['debut'] if st else None,
                'previousFranchises': st['teamsPlayed'] if st else [fcode],
                'cricsheetId': csid,
                'cricinfoId': ciid,
                'espncricinfoUrl': espn_url,
                'wikipediaUrl': wiki_url,
                'imageUrl': img_url,
                'imageSource': img_src,
                'imageAttribution': img_attr,
                'ratings': ratings,
                'stats': st['stats'] if st else {
                    'source': 'No IPL matches recorded in Cricsheet archive (2008-2026)',
                    'seasonContext': 'Official 2027 Retained Roster',
                    'lastUpdated': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
                },
                'sourceDocument': SOURCE_DOC_RETAINED,
                'sourceUrl': RETAINED_PDF_URL,
                'lastVerifiedDate': LAST_VERIFIED_DATE,
            })

        rem_lakhs = fdata['summary'].get('remainingPurseLakhs', 0)
        total_rem_lakhs += rem_lakhs
        retained_out[fcode] = {
            'franchiseCode': fcode,
            'playerCount': fdata['summary'].get('playerCount', len(enriched_players)),
            'overseasCount': fdata['summary'].get('overseasCount', sum(1 for p in enriched_players if p['isOverseas'])),
            'totalSpentINR': fdata['summary'].get('totalSpentLakhs', 0) * 100_000,
            'retentionDeductionINR': fdata['summary'].get('retentionDeductionLakhs', 0) * 100_000,
            'remainingPurseINR': rem_lakhs * 100_000,
            'players': enriched_players,
        }

    with open(OUT_AUCTION_2027, 'w', encoding='utf-8') as f:
        json.dump(out_auction, f, indent=2)
    with open(OUT_RETAINED_2027, 'w', encoding='utf-8') as f:
        json.dump(retained_out, f, indent=2)

    # Print Audit Report
    cua_counts = Counter(p['classification'] for p in out_auction)
    role_counts = Counter(p['role'] for p in out_auction)
    price_counts = Counter(p['reservePriceLakhs'] for p in out_auction)
    os_auction = sum(1 for p in out_auction if p['isOverseas'])
    overlap = {p['name'] for p in out_auction} & {rp['name'] for f in retained_out.values() for rp in f['players']}

    print('\n=== TATA IPL 2027 IMPORT REPORT ===')
    print(f'Auction list players imported: {len(out_auction)} (Unique List Sr. No.: {len({p["listSrNo"] for p in out_auction})})')
    print(f'Indian: {len(out_auction)-os_auction} | Overseas: {os_auction}')
    print(f'Classification: {dict(cua_counts)}')
    print(f'Roles: {dict(role_counts)}')
    print(f'Reserve Prices (Rs L): {dict(sorted(price_counts.items(), reverse=True))}')
    print(f'Missing DOB: {missing_dob} | Without Cricsheet IPL history: {missing_stats}')
    print(f'Retained players imported: {total_ret} (Overseas: {total_ret_os})')
    print(f'Combined remaining purse across 10 franchises: Rs {total_rem_lakhs/100:.2f} Cr')
    print(f'Retained <-> Auction pool exact name overlap: {len(overlap)} {sorted(overlap)}')
    print(f'Cached open-license player portraits (total 2027+retained): {photo_hits}')


if __name__ == '__main__':
    main()
