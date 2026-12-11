/**
 * Allocation-light structural equality used by physical receipt verification.
 * Object comparison intentionally follows Object.keys semantics: only own,
 * enumerable string keys participate, and their insertion order is irrelevant.
 */
export function equalReceiptStructure(a:unknown,b:unknown,seen=new WeakMap<object,WeakSet<object>>()):boolean{
 if(a===b)return true
 if(a===null||b===null||typeof a!=='object'||typeof b!=='object')return false
 if(Array.isArray(a)||Array.isArray(b)){
  if(!Array.isArray(a)||!Array.isArray(b)||a.length!==b.length)return false
  let paired=seen.get(a);if(paired?.has(b))return true;if(!paired){paired=new WeakSet<object>();seen.set(a,paired)}paired.add(b)
  for(let i=0;i<a.length;i+=1)if(!equalReceiptStructure(a[i],b[i],seen))return false
  return true
 }
 let paired=seen.get(a);if(paired?.has(b))return true;if(!paired){paired=new WeakSet<object>();seen.set(a,paired)}paired.add(b)
 const left=a as Record<string,unknown>,right=b as Record<string,unknown>
 // Object.keys ignores inherited and non-enumerable properties. Count the
 // right side's own enumerable keys, then require each left key to be one too;
 // this preserves that contract without allocating or sorting key arrays.
 let rightCount=0
 for(const key in right)if(Object.prototype.propertyIsEnumerable.call(right,key))rightCount+=1
 let leftCount=0
 for(const key in left)if(Object.prototype.propertyIsEnumerable.call(left,key)){
  leftCount+=1
  if(!Object.prototype.propertyIsEnumerable.call(right,key)||!equalReceiptStructure(left[key],right[key],seen))return false
 }
 return leftCount===rightCount
}
