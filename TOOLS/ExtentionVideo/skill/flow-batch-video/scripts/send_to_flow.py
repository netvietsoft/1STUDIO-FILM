#!/usr/bin/env python3
"""send_to_flow.py — Gửi danh sách scene prompts sang extension "Claude to Flow"
qua cầu nối flow-bridge (http://127.0.0.1:8765).

Cách dùng:
  python send_to_flow.py --file scenes.json [--delay 90] [--autostart]
  python send_to_flow.py --status          # kiểm tra bridge + extension đã nhận chưa

scenes.json: JSON array các string, mỗi string là 1 scene prompt.
Chỉ dùng thư viện chuẩn — không cần cài gì.
"""
import argparse
import json
import sys
import urllib.request
import urllib.error

# Console Windows mặc định cp1252 không in được emoji/tiếng Việt → ép UTF-8
for stream in (sys.stdout, sys.stderr):
    try:
        stream.reconfigure(encoding="utf-8", errors="replace")
    except (AttributeError, ValueError):
        pass

BRIDGE = "http://127.0.0.1:8765"


def http(method, path, payload=None):
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(
        BRIDGE + path, data=data, method=method,
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=10) as res:
        return json.loads(res.read().decode("utf-8"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--file", help="File JSON chứa array các scene prompt")
    ap.add_argument("--delay", type=int, default=None, help="Giây giữa 2 cảnh (>=30)")
    ap.add_argument("--autostart", action="store_true", help="Extension tự ▶ Chạy ngay khi nhận")
    ap.add_argument("--status", action="store_true", help="Xem trạng thái bridge/extension")
    args = ap.parse_args()

    try:
        if args.status:
            print(json.dumps(http("GET", "/health"), ensure_ascii=False, indent=2))
            return

        if not args.file:
            ap.error("Cần --file scenes.json (hoặc --status)")
        with open(args.file, encoding="utf-8") as f:
            prompts = json.load(f)
        if not isinstance(prompts, list) or not all(isinstance(p, str) and p.strip() for p in prompts):
            sys.exit("LỖI: file phải là JSON array các string không rỗng")

        payload = {"prompts": prompts}
        if args.delay:
            payload["delaySeconds"] = max(30, args.delay)
        if args.autostart:
            payload["autoStart"] = True

        result = http("POST", "/push", payload)
        print(f"✅ Đã gửi {len(prompts)} cảnh vào bridge (batch id: {result.get('id')}).")
        print("Extension sẽ tự nhận trong tối đa 30 giây — icon extension hiện badge số cảnh.")
        if args.autostart:
            print("autoStart BẬT: extension sẽ tự bấm ▶ Chạy (cần Chrome mở + tab Flow đã đăng nhập).")
        else:
            print("Mở popup extension rồi bấm ▶ Chạy để bắt đầu điền vào Flow.")
    except (urllib.error.URLError, ConnectionError) as e:
        sys.exit(
            f"LỖI: không kết nối được bridge {BRIDGE} ({e}).\n"
            "→ Bridge tự chạy cùng Claude Desktop (config MCP flow-bridge); "
            "hoặc chạy tay: node D:\\SetupC\\WWW\\ExtentionVideo\\bridge\\flow-bridge.js"
        )


if __name__ == "__main__":
    main()
