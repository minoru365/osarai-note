"""Run python habit_board/serve.py --lan <local IPv4/prefix> for a household trial."""
import argparse
import ipaddress
import json
import os
import sqlite3
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from board import AVATARS, Board, Problem

ASSETS = Path(__file__).parent / 'web'
FILES = {'/': ('index.html', 'text/html'), '/app.js': ('app.js', 'text/javascript'),
         '/qr.js': ('qr.js', 'text/javascript'), '/pairing.js': ('pairing.js', 'text/javascript'),
         '/style.css': ('style.css', 'text/css')}
for avatar in AVATARS:
    path = f'avatars/{avatar}.png'
    FILES['/' + path] = (path, 'image/png')
for weight in ('Medium', 'Bold', 'ExtraBold'):
    filename = f'fonts/MPLUSRounded1c-{weight}.ttf'
    FILES['/' + filename] = (filename, 'font/ttf')


def handler(board, address):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def send(self, status, content, mime='application/json'):
            self.send_response(status)
            self.send_header('Content-Type', mime if mime in ('font/ttf','image/png') else mime + '; charset=utf-8')
            self.send_header('Content-Length', str(len(content)))
            self.send_header('Cache-Control', 'private, max-age=86400' if mime in ('font/ttf','image/png') else 'no-store')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('Referrer-Policy', 'no-referrer')
            self.send_header('Content-Security-Policy', "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
            self.end_headers()
            self.wfile.write(content)

        def allowed(self):
            expected = f'{address.ip}:{self.server.server_port}'
            return (ipaddress.ip_address(self.client_address[0]) in address.network
                    and self.headers.get('Host') == expected
                    and self.headers.get('Origin', 'http://' + expected) == 'http://' + expected)

        def do_GET(self):
            if not self.allowed():
                self.send(403, b'{}')
            elif self.path in FILES:
                filename, mime = FILES[self.path]
                self.send(200, (ASSETS / filename).read_bytes(), mime)
            else:
                self.send(404, b'{}')

        def do_POST(self):
            try:
                if not self.allowed():
                    raise Problem(403, '接続元を確認してください。')
                size = int(self.headers.get('Content-Length', '0'))
                if self.headers.get('Content-Type') != 'application/json' or not 0 < size <= 4096:
                    raise Problem(400, '入力を確認してください。')
                data = json.loads(self.rfile.read(size))
                if not isinstance(data, dict):
                    raise ValueError()
                if self.path == '/api/pair' and isinstance(data.get('code'), str):
                    result = dict(token=board.pair(data['code']))
                elif self.path in ('/api/qr-start','/api/qr-info','/api/qr-approve','/api/qr-claim','/api/qr-cancel'):
                    result = board.qr_pair(self.path[5:], data, self.headers.get('Authorization','').removeprefix('Bearer '))
                elif self.path in ('/api/view', '/api/save', '/api/act', '/api/copy', '/api/archive', '/api/review', '/api/profile', '/api/register'):
                    token = self.headers.get('Authorization', '').removeprefix('Bearer ')
                    result = board.call(token, self.path[5:], data)
                else:
                    raise Problem(404, '操作が見つかりません。')
                self.send(200, json.dumps(result).encode())
            except Problem as error:
                self.send(error.status, json.dumps(dict(error=str(error))).encode())
            except (ValueError, TypeError, sqlite3.ProgrammingError):
                self.send(400, b'{}')
            except sqlite3.Error:
                self.send(503, json.dumps(dict(error='保存先に接続できません。')).encode())
    return Handler


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--lan', default='127.0.0.1/32')
    parser.add_argument('--port', default=8714, type=int)
    args = parser.parse_args()
    address = ipaddress.IPv4Interface(args.lan)
    private = ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '127.0.0.1/32']
    if not any(address.network.subnet_of(ipaddress.ip_network(net)) for net in private):
        parser.error('Specify the local home interface and network prefix.')
    folder = Path(os.getenv('LOCALAPPDATA') or Path.home()) / 'StudySupport-Habits'
    folder.mkdir(parents=True, exist_ok=True)
    board = Board(folder / 'habits.sqlite')
    with ThreadingHTTPServer((str(address.ip), args.port), handler(board, address)) as server:
        print(f'http://{address.ip}:{args.port}/', flush=True)
        print('15分間有効・各1回。スマホの登録コード:', board.codes['parent'], flush=True)
        print('テレビの登録コード:', board.codes['tv'], flush=True)
        print('タブレットの登録コード:', board.codes['tablet'], flush=True)
        server.serve_forever()


if __name__ == '__main__':
    main()
