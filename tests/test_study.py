"""v4 planner cache and save tests use temporary data only."""
import copy
import json
import pathlib
import tempfile
import unittest
from unittest.mock import patch
import advanced

import app
import study


class StudyTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.original = app.DATA
        app.DATA = pathlib.Path(self.tmp.name)
        app.NOTEBOOK_PATHS.clear()
        app.NOTEBOOK_META_CACHE.clear()
        self.book = dict(id='test', title='Study', cells=[
            dict(id='p', type='problem', title='Find x', reviewDate='2026-12-20'),
            dict(id='q', type='code', code='print("example")')],
            tasks=[dict(id='t', text='Test', kind='Exam', due='2027-01-03')],
            cards=[dict(id='c', front='Question', back='Answer', due='2027-01-03', source='q')])

    def tearDown(self):
        app.DATA = self.original
        app.NOTEBOOK_PATHS.clear()
        app.NOTEBOOK_META_CACHE.clear()
        study._CACHE.clear()
        self.tmp.cleanup()

    def test_metadata_acknowledgement_and_conflict(self):
        response = study.commit(app, copy.deepcopy(self.book))
        self.assertFalse('cards' in response or 'cells' in response)
        self.assertEqual(response['count'], 2)
        first = app.read('test')
        second = copy.deepcopy(first)
        first['title'] = 'Renamed'
        study.commit(app, first)
        with self.assertRaisesRegex(ValueError, 'changed on disk'):
            study.commit(app, second)
        self.assertEqual(app.read('test')['title'], 'Renamed')
        self.assertEqual(app.read('test')['cards'], self.book['cards'])

    def test_compact_index_invalidation(self):
        app.save(self.book)
        view = study.overview(app)
        self.assertNotIn('Answer', json.dumps(view))
        self.assertNotIn('example', json.dumps(view))
        item = view['notebooks'][0]
        self.assertEqual(item['problems'][0]['text'], 'Find x')
        self.assertEqual(item['due'], ['2027-01-03'])
        with patch.object(app, 'read', side_effect=AssertionError('Index was not reused')):
            self.assertEqual(study.overview(app), view)
        self.book['tasks'][0]['text'] = 'Different'
        app.save(self.book)
        self.assertEqual(study.overview(app)['notebooks'][0]['tasks'][0]['text'], 'Different')
        app.delete_notebook('test')
        self.assertEqual(study.overview(app)['notebooks'], [])
        self.assertFalse(study._CACHE)

    def test_index_old_notebook_and_dates(self):
        self.assertEqual(study.summarize({'cells': [None]}), dict(tasks=[], problems=[], due=[]))
        self.assertEqual(study._date('2025-02-29'), '')
        self.assertEqual(study._date('2024-02-29'), '2024-02-29')
        self.assertEqual(study._date('2024-2-9'), '')
        self.assertEqual(study._date(None), '')

    def test_legacy_and_nested(self):
        self.book.pop('cards')
        self.book['folder'] = 'CS/Python'
        app.save(self.book)
        old = app.read('test')
        old['cards'] = [dict(front='পাইথন', back='Python', id='a', due='2026-12-20')]
        saved = study.commit(app, old)
        self.assertEqual(saved['folder'], 'CS/Python')
        self.assertEqual(app.read('test')['cards'][0]['front'], 'পাইথন')
        self.assertTrue(app.advanced.history_list('test'))

    def test_share_snapshot_keeps_study_data_private(self):
        app.save(self.book)
        with patch.object(advanced, 'SHARE_SERVER', object()), patch.object(advanced, 'SHARES', {}), patch.object(advanced, 'SHARE_URL', 'http://localhost'):
            result = advanced.share_action({'id': 'test'})
            snapshot = advanced.SHARES[result['token']]['book']
            self.assertNotIn('tasks', snapshot)
            self.assertNotIn('cards', snapshot)
            self.assertEqual(len(app.read('test')['cards']), 1)
            self.assertEqual(len(app.read('test')['tasks']), 1)

    def test_stale_save_after_delete(self):
        app.save(self.book)
        app.delete_notebook('test')
        with self.assertRaisesRegex(ValueError, 'Trash'):
            study.commit(app, self.book)
        self.assertEqual(app.listing(), [])


if __name__ == '__main__':
    unittest.main()
