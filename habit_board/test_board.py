import concurrent.futures
import tempfile
import unittest
import datetime
import sqlite3
from contextlib import closing
from unittest.mock import patch
from pathlib import Path

from board import Board, Problem


class BoardTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / 'board.db'
        self.board = Board(self.path)
        self.initial_code = self.board.registration_code
        self.parent = self.board.pair(self.initial_code)
        self.tv = self.add_device(self.board, self.parent)
        self.day = self.board.call(self.parent, 'view', {})['weekday']
        with closing(sqlite3.connect(self.path)) as db, db:
            db.executemany('INSERT INTO profile VALUES(?,?,?)', [(a,'テスト','orange') for a in ['🐰','🦊','🐻']])
        for animal in ['🐰', '🦊']:
            self.edit(animal)

    def add_device(self, board, approver, kind='tv'):
        request = board.qr_pair('qr-start', {'kind':kind}, '')
        board.qr_pair('qr-approve', request, approver)
        board.qr_pair('qr-claim', request, '')
        return request['secret']

    def test_simultaneous_initial_registration(self):
        board = Board(self.path)
        code = board.registration_code
        def attempt(_):
            try:
                board.pair(code)
                return 200
            except Problem as error:
                return error.status
        with concurrent.futures.ThreadPoolExecutor(2) as pool:
            self.assertEqual(sorted(pool.map(attempt, range(2))), [200, 403])

    def status(self, fn, *args):
        try:
            fn(*args)
            return 200
        except Problem as error:
            return error.status

    def test_host_launch_secret_is_single_use(self):
        published = []
        board = Board(self.path, publish=published.append)
        first = published[-1]
        self.assertGreaterEqual(len(first), 32)
        for bad in ['', 'x', None, 123, first + 'x']:
            self.assertEqual(self.status(board.launch_pair, bad), 403)
        token = board.launch_pair(first)
        self.assertEqual(board.call(token, 'view', {})['role'], 'parent')
        self.assertEqual(self.status(board.launch_pair, first), 403)
        self.assertNotEqual(published[-1], first)
        self.assertEqual(self.status(board.launch_pair, published[-1]), 200)
        restarted = []
        Board(self.path, publish=restarted.append)
        self.assertNotEqual(restarted[-1], published[-1])

    def test_host_launch_reuses_parent_token_but_consumes_secret(self):
        published = []
        board = Board(self.path, publish=published.append)
        secret = published[-1]
        self.assertEqual(board.launch_pair(secret, self.parent), self.parent)
        self.assertEqual(self.status(board.launch_pair, secret), 403)
        secret = published[-1]
        token = board.launch_pair(secret, self.tv)
        self.assertNotIn(token, (self.tv, self.parent))
        self.assertEqual(board.call(token, 'view', {})['role'], 'parent')

    def test_host_launch_publish_failure(self):
        published = []
        board = Board(self.path, publish=published.append)
        secret = published[-1]
        def fail(_):
            raise OSError('locked')
        board.publish = fail
        with closing(sqlite3.connect(self.path)) as db:
            before = db.execute('SELECT count(*) FROM device').fetchone()
        self.assertEqual(self.status(board.launch_pair, secret), 503)
        with closing(sqlite3.connect(self.path)) as db:
            self.assertEqual(db.execute('SELECT count(*) FROM device').fetchone(), before)
        board.publish = published.append
        self.assertEqual(self.status(board.launch_pair, secret), 403)

    def test_simultaneous_host_launch(self):
        published = []
        board = Board(self.path, publish=published.append)
        secret = published[-1]
        with concurrent.futures.ThreadPoolExecutor(2) as pool:
            results = sorted(pool.map(lambda _: self.status(board.launch_pair, secret), range(2)))
        self.assertEqual(results, [200, 403])

    def test_issue_registration_code(self):
        self.assertEqual(self.status(self.board.issue_code, ''), 401)
        self.assertEqual(self.status(self.board.issue_code, 'bad'), 401)
        self.assertEqual(self.status(self.board.issue_code, self.tv), 403)
        with patch('board.time.monotonic', return_value=1000):
            old = self.board.issue_code(self.parent)['code']
            code = self.board.issue_code(self.parent)['code']
        self.assertRegex(code, r'^[0-9]{12}$')
        with patch('board.time.monotonic', return_value=1001):
            self.assertEqual(self.status(self.board.pair, old), 403)
        with patch('board.time.monotonic', return_value=1900):
            self.assertEqual(self.status(self.board.pair, code), 403)
        with patch('board.time.monotonic', return_value=2000):
            code = self.board.issue_code(self.parent)['code']
        with patch('board.time.monotonic', return_value=2899):
            self.assertEqual(self.board.call(self.board.pair(code), 'view', {})['role'], 'parent')
            self.assertEqual(self.status(self.board.pair, code), 403)

    def edit(self, animal):
        version = self.board.call(self.parent, 'view', {})['version']
        self.board.call(self.parent, 'save', dict(version=version, animal=animal, title='したく',
                        days=[self.day], start='07:00', focus=10, rest=3))

    def action(self, row, mode, token=None):
        return self.board.call(token or self.tv, 'act', dict(id=row['id'], mode=mode,
                               date=self.view()['date'], sequence=row['sequence']))

    def view(self):
        return self.board.call(self.tv, 'view', {})

    def test_permissions_and_pairing(self):
        for token, operation in [('', 'view'), ('bad', 'act'), ('expired', 'save')]:
            with self.assertRaises(Problem) as err:
                self.board.call(token, operation, {})
            self.assertIn(err.exception.status, [401, 403])
        with self.assertRaises(Problem):
            self.board.pair(self.initial_code)

    def test_empty_registration_and_independent_ids(self):
        board = Board(Path(self.temp.name) / 'new.db')
        parent = board.pair(board.registration_code)
        tv = self.add_device(board, parent)
        self.assertEqual(board.call(tv,'view',{})['profiles'], {})
        form = dict(nickname='そら', color='mint', avatar='shrimp', version=0)
        for token, data in [('',form),(parent,{**form,'nickname':'  '}),(parent,{**form,'avatar':'missing'})]:
            with self.assertRaises(Problem):
                board.call(token,'register',data)
        first = board.call(tv,'register',form)['animal']
        with self.assertRaises(Problem):
            board.call(parent,'register',form)
        second = board.call(parent,'register',{**form,'version':1})['animal']
        self.assertNotEqual(first,second)
        self.assertEqual(board.call(tv,'view',{})['profiles'][first]['avatar'],'shrimp')

    def test_used_legacy_plan_survives_without_unused_slots(self):
        path = Path(self.temp.name) / 'legacy.db'
        Board(path)
        with closing(sqlite3.connect(path)) as db, db:
            db.execute("INSERT INTO plan VALUES(1,'🐰','したく',0,'07:00',10,3)")
            db.execute("INSERT INTO progress VALUES('2026-12-01',1,'done',0,1)")
        board = Board(path)
        view = board.call(board.pair(board.registration_code),'view',{})
        self.assertEqual(set(view['profiles']), {'🐰'})
        self.assertEqual(view['stickers']['🐰'],1)

    def test_conflict_does_not_overwrite(self):
        with self.assertRaises(Problem) as err:
            self.board.call(self.parent, 'save', dict(version=0))
        self.assertEqual(err.exception.status, 409)
        self.assertEqual(len(self.view()['rows']), 2)

    def test_timers_are_independent_and_persistent(self):
        first, second = self.view()['rows']
        self.action(first, 'focus')
        rows = Board(self.path).call(self.tv, 'view', {})['rows']
        self.assertGreater(rows[0]['until'], 0)
        self.assertEqual(rows[1]['until'], 0)
        self.action(rows[0], 'rest')
        self.assertEqual(self.view()['rows'][0]['mode'], 'rest')
        with self.assertRaises(Problem):
            self.action(first, 'focus')

    def test_repeat_and_simultaneous_completion_award_once(self):
        first = self.view()['rows'][0]
        with concurrent.futures.ThreadPoolExecutor(2) as pool:
            list(pool.map(lambda _: self.action(first, 'done'), range(2)))
        self.assertEqual(self.view()['stickers'][first['animal']], 1)
        with self.assertRaises(Problem):
            self.action(first, 'rest')

    def test_same_child_cannot_start_two_timers(self):
        self.edit('🐰')
        first, _, later = self.view()['rows']
        self.action(first, 'focus')
        with self.assertRaises(Problem):
            self.action(later, 'focus')
        self.assertEqual(self.view()['rows'][2]['mode'], 'ready')

    def test_expired_code_and_one_day_edit(self):
        code = Board(self.path)
        code.expires = 0
        with self.assertRaises(Problem):
            code.pair(code.registration_code)
        days = [self.day, (self.day + 1) % 7]
        draft = dict(version=2, animal='🐻', title='よむ', days=days, start='17:00', focus=10, rest=3)
        self.board.call(self.parent, 'save', draft)
        plan = self.board.call(self.parent, 'view', {})['plan']
        row = next(r for r in plan if r['animal'] == '🐻' and r['weekday'] == self.day)
        self.board.call(self.parent, 'save', {**draft, 'version':3, 'days':[self.day], 'id':row['id'], 'start':'18:30'})
        plan = self.board.call(self.parent, 'view', {})['plan']
        self.assertEqual({r['start'] for r in plan if r['animal'] == '🐻'}, {'17:00', '18:30'})

    def test_invalid_save_and_wrong_date_are_atomic(self):
        row = self.view()['rows'][0]
        with self.assertRaises(Problem):
            self.board.call(self.tv, 'act', dict(id=row['id'], date='2000-01-01', mode='done', sequence=0))
        with self.assertRaises(Problem):
            self.board.call(self.parent, 'save', dict(version=2, days=[]))
        self.assertEqual(self.view()['version'], 2)
        self.assertEqual(self.view()['stickers'], {})

    def test_overwrite_and_archive_keep_stickers(self):
        row = self.view()['rows'][0]
        self.action(row, 'done')
        payload = dict(version=2, source=(self.day+1)%7, days=[self.day], animal=row['animal'], replace=True)
        with self.assertRaises(Problem):
            self.board.call('', 'copy', payload)
        self.board.call(self.tv, 'copy', payload)
        self.assertEqual(len(self.view()['rows']), 1)
        self.assertEqual(self.view()['stickers'][row['animal']], 1)
        with self.assertRaises(Problem):
            self.action(row, 'focus')

    def test_archive_is_guarded_and_optimistic(self):
        payload = dict(version=2, id=self.view()['rows'][0]['id'])
        with self.assertRaises(Problem):
            self.board.call('', 'archive', payload)
        self.board.call(self.tv, 'archive', payload)
        with self.assertRaises(Problem):
            self.board.call(self.parent, 'archive', payload)

    def test_tablet_registration_profile_and_local_review(self):
        tablet = self.add_device(self.board, self.parent, 'tablet')
        self.assertEqual(self.board.call(tablet, 'view', {})['role'], 'parent')
        profile = dict(version=2, animal='🐰', nickname='そら', color='mint')
        for operation in ('profile','review'):
            with self.assertRaises(Problem):
                self.board.call('', operation, profile)
        self.board.call(tablet, 'profile', profile)
        self.assertEqual(self.view()['profiles']['🐰']['nickname'], 'そら')
        self.board.call(tablet, 'review', profile)
        self.assertEqual(self.board.call(self.parent, 'view', {})['notice']['animal'], '🐰')
        self.assertEqual(self.view()['notice']['animal'], '🐰')

    def test_next_week_starts_fresh_with_earned_sticker(self):
        row = self.view()['rows'][0]
        self.action(row, 'done')
        next_week = datetime.date.today() + datetime.timedelta(days=7)
        with patch('board.datetime.date') as date:
            date.today.return_value = next_week
            state = self.view()
        self.assertEqual(state['rows'][0]['mode'], 'ready')
        self.assertEqual(state['stickers'][row['animal']], 1)

    def test_week_copy_preserves_timers_and_rejects_stale_or_unregistered(self):
        row = self.view()['rows'][0]
        self.action(row, 'focus')
        self.board.call(self.tv, 'save', {**row, 'end':'07:30', 'version':2, 'days':[self.day]})
        payload = dict(version=3, animal=row['animal'], source=self.day, days=list(range(7)))
        with self.assertRaises(Problem):
            self.board.call('', 'copy', payload)
        self.board.call(self.tv, 'copy', payload)
        with self.assertRaises(Problem):
            self.board.call(self.parent, 'copy', payload)
        self.board.call(self.parent, 'copy', {**payload, 'version':4})
        plan = self.board.call(self.parent, 'view', {})['plan']
        copies = [r for r in plan if r['animal'] == row['animal']]
        self.assertEqual(len(copies), 7)
        self.assertTrue(all(r['end'] == '07:30' for r in copies))
        self.assertEqual(self.view()['rows'][0]['mode'], 'focus')
        with self.assertRaises(Problem):
            self.board.call(self.parent, 'save', {**row, 'end':'06:30', 'version':5, 'days':[self.day]})
