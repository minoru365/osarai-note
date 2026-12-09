import http.client
import ipaddress
import json
import tempfile
import threading
import unittest
from unittest.mock import patch
from http.server import ThreadingHTTPServer
from pathlib import Path

from board import Board
from serve import handler


class AccessTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.board = Board(Path(temp.name) / 'board.db')
        network = ipaddress.ip_interface('127.0.0.1/32')
        self.server = ThreadingHTTPServer(('127.0.0.1', 0), handler(self.board, network))
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def post(self, route, body, **headers):
        conn = http.client.HTTPConnection('127.0.0.1', self.server.server_port, timeout=3)
        try:
            conn.request('POST', '/api/' + route, json.dumps(body),
                         headers={'Content-Type': 'application/json', **headers})
            res = conn.getresponse()
            return res.status, json.loads(res.read())
        finally:
            conn.close()

    def test_origin_host_and_unregistered_device(self):
        code = dict(code=self.board.registration_code)
        self.assertEqual(self.post('pair', code, Origin='http://example.invalid')[0], 403)
        self.assertEqual(self.post('pair', code, Host='example.invalid')[0], 403)
        self.assertEqual(self.post('view', {})[0], 401)
        status, result = self.post('pair', code)
        self.assertEqual(status, 200)
        self.assertEqual(self.post('view', {}, Authorization='Bearer ' + result['token'])[0], 200)
        self.assertEqual(self.post('pair', code)[0], 403)

    def test_qr_pairing(self):
        parent = self.board.pair(self.board.registration_code)
        request = self.board.qr_pair('qr-start', {'kind':'tv'}, '')
        self.board.qr_pair('qr-approve', request, parent)
        self.board.qr_pair('qr-claim', request, '')
        viewer = request['secret']
        auth = {'Authorization':'Bearer ' + parent}
        for kind,role in [('tv','tv'), ('pc','parent'), ('tablet','parent')]:
            status, qr = self.post('qr-start', {'kind':kind})
            self.assertEqual(status, 200)
            scan = {'id':qr['id']}
            target = {**scan,'secret':qr['secret']}
            self.assertEqual(self.post('qr-approve',scan)[0],401)
            self.assertEqual(self.post('qr-approve',scan,Authorization='Bearer '+viewer)[0],403)
            self.assertEqual(self.post('qr-info',scan,**auth)[1], {'kind':kind,'number':qr['number']})
            self.assertEqual(self.post('qr-claim',target)[1], {'ready':False})
            self.assertEqual(self.post('qr-approve',scan,**auth)[0],200)
            self.assertEqual(self.post('qr-claim',{**target,'secret':qr['id']})[0],403)
            result = self.post('qr-claim',target)[1]
            self.assertTrue(result['ready'])
            self.assertEqual(self.post('view',{},Authorization='Bearer '+qr['secret'])[1]['role'],role)
            self.assertTrue(self.post('qr-claim',target)[1]['ready'])

    def test_host_launch_and_issue_code_routes(self):
        secret = self.board.launch_secret
        self.assertEqual(self.post('launch', {'secret':secret}, Origin='http://example.invalid')[0], 403)
        self.assertEqual(self.post('launch', {'secret':secret}, Host='example.invalid')[0], 403)
        self.assertEqual(self.post('launch', {'secret':'wrong'})[0], 403)
        status, result = self.post('launch', {'secret':secret})
        self.assertEqual(status, 200)
        self.assertEqual(self.post('launch', {'secret':secret})[0], 403)
        auth = {'Authorization':'Bearer ' + result['token']}
        self.assertEqual(self.post('issue-code', {})[0], 401)
        status, issued = self.post('issue-code', {}, **auth)
        self.assertEqual(status, 200)
        self.assertEqual(self.post('pair', {'code':issued['code']})[0], 200)
        request = self.board.qr_pair('qr-start', {'kind':'tv'}, '')
        self.board.qr_pair('qr-approve', request, result['token'])
        self.board.qr_pair('qr-claim', request, '')
        self.assertEqual(self.post('issue-code', {}, Authorization='Bearer ' + request['secret'])[0], 403)
        status, again = self.post('launch', {'secret':self.board.launch_secret}, **auth)
        self.assertEqual((status, again['token']), (200, result['token']))

    def test_launch_file_is_replaced_atomically(self):
        from serve import write_launch
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'launch.json'
            write_launch(path, 'http://127.0.0.1:8714/', 'one')
            write_launch(path, 'http://127.0.0.1:8714/', 'two')
            self.assertEqual(json.loads(path.read_text(encoding='utf-8')),
                             {'url':'http://127.0.0.1:8714/', 'secret':'two'})
            self.assertEqual([p.name for p in Path(folder).iterdir()], ['launch.json'])

    def test_qr_expiry_and_cancel(self):
        for expired in [False,True]:
            with patch('board.time.monotonic',return_value=100):
                qr = self.post('qr-start',{'kind':'tv'})[1]
                if not expired:
                    self.assertEqual(self.post('qr-cancel',qr)[0],200)
                    self.assertEqual(self.post('qr-claim',qr)[0],410)
            with patch('board.time.monotonic',return_value=401):
                self.assertEqual(self.post('qr-claim',qr)[0],410)
