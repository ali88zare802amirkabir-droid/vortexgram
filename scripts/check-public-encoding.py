#!/usr/bin/env python3
"""Check public/ files for encoding issues: UTF-8 BOM, U+FFFD, and '???' sequences.
Usage: python scripts/check-public-encoding.py [--root public] [--json out.json]
Exits 0 if clean, 1 if issues found.
"""
import argparse
import json
import os
import re
import sys

EXTS = {'.js', '.css', '.html', '.json'}


def scan(root):
    issues = []
    scanned = 0
    for dirpath, _, filenames in os.walk(root):
        for fn in filenames:
            ext = os.path.splitext(fn)[1].lower()
            if ext not in EXTS:
                continue
            path = os.path.join(dirpath, fn)
            scanned += 1
            with open(path, 'rb') as f:
                raw = f.read()
            file_issues = []
            if raw.startswith(b'\xef\xbb\xbf'):
                file_issues.append({'type': 'BOM', 'detail': 'UTF-8 BOM present'})
            try:
                text = raw.decode('utf-8')
            except UnicodeDecodeError as e:
                file_issues.append({'type': 'DECODE_ERROR', 'detail': str(e)})
                issues.append({'file': path.replace('\\', '/'), 'issues': file_issues})
                continue
            fffd = [m.start() for m in re.finditer('\ufffd', text)]
            if fffd:
                file_issues.append({'type': 'FFFD', 'count': len(fffd), 'positions': fffd[:20]})
            qqq = [(m.start(), m.end()) for m in re.finditer(r'\?{3,}', text)]
            if qqq:
                samples = []
                for s, e in qqq[:10]:
                    ctx_s = max(0, s - 20)
                    ctx_e = min(len(text), e + 20)
                    samples.append({'pos': s, 'len': e - s, 'context': text[ctx_s:ctx_e]})
                file_issues.append({'type': 'QQQ', 'count': len(qqq), 'samples': samples})
            if file_issues:
                issues.append({'file': path.replace('\\', '/'), 'issues': file_issues})
    return {'root': root, 'scanned_files': scanned, 'issue_files': len(issues), 'issues': issues}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', default='public')
    ap.add_argument('--json', dest='json_out')
    args = ap.parse_args()
    report = scan(args.root)
    if args.json_out:
        with open(args.json_out, 'w', encoding='utf-8') as f:
            json.dump(report, f, ensure_ascii=False, indent=2)
    total = sum(
        sum(i.get('count', 1) for i in item['issues'])
        for item in report['issues']
    )
    print(f"Scanned: {report['scanned_files']} files in {report['root']}")
    print(f"Files with issues: {report['issue_files']}")
    print(f"Total issues: {total}")
    if report['issues']:
        for item in report['issues']:
            print(f"  - {item['file']}: {[i['type'] for i in item['issues']]}")
        return 1
    print("OK: no BOM, no U+FFFD, no '???' sequences found.")
    return 0


if __name__ == '__main__':
    sys.exit(main())
