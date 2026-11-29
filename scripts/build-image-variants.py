#!/usr/bin/env python3
"""build-image-variants.py — 사례 사진 축소본(480w/960w) 생성

왜: assets/cases/ 원본(최대 1800px·480KB)이 목록 카드·본문에 그대로 나가서
휴대폰 LTE에서 사례 페이지 LCP가 5초를 넘었다(종합평가 ⑤). 카드 한 칸은
356px, 본문 칼럼은 712px라 원본 폭의 절반도 안 쓴다.

하는 일: assets/cases/*.jpg 마다 assets/cases/resized/<이름>-480w.jpg 와
-960w.jpg 를 만든다. 원본이 목표 폭보다 작으면 확대하지 않고 원본 폭 그대로
저장한다(뻥튀기 금지 — 480/960 이름은 유지해 참조 규칙을 한 가지로 둔다).

- EXIF 는 저장 시 버려진다(위치정보 포함) — PIL 기본 동작.
- 원본은 절대 건드리지 않는다. resized/ 만 쓴다.
- 다시 돌려도 안전하다: 원본보다 새 출력이 이미 있으면 건너뛴다.
  강제 재생성은 --force.

사용: python3 scripts/build-image-variants.py [--force]
      python3 scripts/build-image-variants.py --only assets/cases/a.jpg [assets/cases/b.jpg …]
        (2026-11-29) 새 사진 몇 장만 — 그 사진의 축소본만 새로 만든다(scripts/add-case.mjs 가 쓴다).
        전체 실행은 파일 시각으로 '최신'을 고르는데, 새로 받은 저장소에서는 시각이 뒤섞여 옛 축소본까지 다시 쓸 수 있다.
검사: scripts/ensure-image-variants.mjs 가 누락·비대를 잡는다.
"""
import os
import sys
import glob
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(ROOT, 'assets', 'cases')
OUT_DIR = os.path.join(SRC_DIR, 'resized')
WIDTHS = (480, 960)
QUALITY = 78

def only_sources(paths):
    """--only 로 받은 사진 경로(저장소 기준 또는 절대 경로) — assets/cases/ 바로 아래 .jpg 만 받는다."""
    sources = []
    for p in paths:
        src = os.path.abspath(p if os.path.isabs(p) else os.path.join(ROOT, p))
        if os.path.dirname(src) != os.path.abspath(SRC_DIR) or not src.endswith('.jpg') or not os.path.isfile(src):
            raise SystemExit(f'--only 는 assets/cases/ 의 .jpg 사진만 받는다: {p}')
        sources.append(src)
    return sources


def build(force=False, only=None):
    os.makedirs(OUT_DIR, exist_ok=True)
    made, kept = 0, 0
    sources = only_sources(only) if only else sorted(glob.glob(os.path.join(SRC_DIR, '*.jpg')))
    for src in sources:
        stem = os.path.splitext(os.path.basename(src))[0]
        for w in WIDTHS:
            out = os.path.join(OUT_DIR, f'{stem}-{w}w.jpg')
            if not force and not only and os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(src):
                kept += 1
                continue
            im = Image.open(src)
            im = im.convert('RGB')
            if im.width > w:
                im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
            im.save(out, 'JPEG', quality=QUALITY, optimize=True, progressive=True)
            made += 1
    print(f'변형 {made}개 생성, {kept}개 최신 유지 → {os.path.relpath(OUT_DIR, ROOT)}/')

if __name__ == '__main__':
    args = sys.argv[1:]
    if '--only' in args:
        build(only=args[args.index('--only') + 1:])
    else:
        build(force='--force' in args)
