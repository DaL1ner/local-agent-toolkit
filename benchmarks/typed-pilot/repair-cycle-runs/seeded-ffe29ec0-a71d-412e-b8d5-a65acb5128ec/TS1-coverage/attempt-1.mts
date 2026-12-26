import {test} from 'node:test';
import assert from 'node:assert/strict';
import {selectRevision} from './subject.mts';
test('empty input',()=>assert.deepEqual(selectRevision([],null),{kind:'missing'}));
