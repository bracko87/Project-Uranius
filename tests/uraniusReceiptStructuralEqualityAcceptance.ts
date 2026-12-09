import assert from 'node:assert/strict'
import {equalReceiptStructure} from '../src/race-engine/simulation/receiptStructuralEquality'

const left={alpha:1,beta:{first:2,second:[3,4]}}
const reordered={beta:{second:[3,4],first:2},alpha:1}
assert.equal(equalReceiptStructure(left,reordered),true,'different own enumerable key order must compare equal')
assert.equal(equalReceiptStructure(left,{alpha:1,beta:{first:2,second:[3,5]}}),false,'nested value differences must be detected')

const nonEnumerableReplacement:Record<string,unknown>={replacement:1}
Object.defineProperty(nonEnumerableReplacement,'alpha',{value:1,enumerable:false})
assert.equal(equalReceiptStructure({alpha:1},nonEnumerableReplacement),false,
 'a non-enumerable own key must not substitute for a different enumerable key')

const inheritedLeft=Object.assign(Object.create({inherited:'left'}),{own:7})
const inheritedRight=Object.assign(Object.create({inherited:'right',other:'ignored'}),{own:7})
assert.equal(equalReceiptStructure(inheritedLeft,inheritedRight),true,'inherited keys must be ignored')

const nonEnumerableLeft={visible:9}
const nonEnumerableRight={visible:9}
Object.defineProperty(nonEnumerableLeft,'hidden',{value:'left',enumerable:false})
Object.defineProperty(nonEnumerableRight,'hidden',{value:'right',enumerable:false})
assert.equal(equalReceiptStructure(nonEnumerableLeft,nonEnumerableRight),true,'non-enumerable values must be ignored')

const nestedInheritedA={child:Object.assign(Object.create({x:1}),{y:2})}
const nestedInheritedB={child:Object.assign(Object.create({x:99}),{y:2})}
assert.equal(equalReceiptStructure(nestedInheritedA,nestedInheritedB),true,'nested inherited properties must be ignored')

console.log('PASS receipt equality: enumerable membership, non-enumerable/inherited keys, reordered and nested objects')
