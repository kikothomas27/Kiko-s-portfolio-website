import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pbkdf2Sync} from 'node:crypto';
import {validateContent,passwordMatches} from '../functions/api/[[path]].js';
const sample=()=>({works:[{id:'work-one',title:'Work',images:['assets/example.jpg']}],shows:[],featuredShow:''});
test('password is verified against a salted hash',async()=>{const salt='a-test-salt',hash=pbkdf2Sync('a-long-test-password',salt,100000,32,'sha256').toString('hex');assert.equal(await passwordMatches('a-long-test-password',`100000:${salt}:${hash}`),true);assert.equal(await passwordMatches('wrong',`100000:${salt}:${hash}`),false);assert.equal(await passwordMatches('wrong',''),false)});
test('validation rejects executable URLs and duplicate IDs',()=>{let c=sample();c.works[0].images=['javascript:alert(1)'];assert.throws(()=>validateContent(c));c=sample();c.works[0].publication='javascript:alert(1)';assert.throws(()=>validateContent(c));c=sample();c.works.push(c.works[0]);assert.throws(()=>validateContent(c))});
test('featured show must exist and not be deleted',()=>{const c=sample();c.featuredShow='missing';assert.throws(()=>validateContent(c));c.shows=[{id:'missing',title:'Show',images:[],deleted:true}];assert.throws(()=>validateContent(c))});
test('validation keeps plain text and soft deletion',()=>{const c=sample();c.works[0].title='<script>alert(1)</script>';c.works[0].deleted=true;const validated=validateContent(c);assert.equal(validated.works[0].title,c.works[0].title);assert.equal(validated.works[0].deleted,true)});
