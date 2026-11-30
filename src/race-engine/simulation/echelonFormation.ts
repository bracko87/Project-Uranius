// Offline synthetic discrete-slot echelon geometry. This is not an aerodynamic
// calibration and is deliberately separate from the legacy group shelter path.
export interface RoadWidthSegment {
  readonly fromKm:number
  readonly toKm:number
  readonly widthMeters:number
}
export interface EchelonReviewPolicy {
  readonly provenance:'synthetic_review_fixture'
  readonly slotSpacingMeters:number
  readonly rowSpacingMeters:number
  readonly minimumCrosswindKmh:number
  readonly protectedCrosswindEnergyMultiplier:number
  readonly headwindEnergyMultiplier:number
  readonly tailwindEnergyMultiplier:number
  readonly shelteredExposureRate:number
  readonly maximumShelteredRows:number
  readonly rotationDurationSeconds:number
  readonly minimumPullerEnergy:number
  readonly minimumPullerTeamwork:number
}
export const DEFAULT_ECHELON_REVIEW_POLICY:Readonly<EchelonReviewPolicy>=Object.freeze({
  provenance:'synthetic_review_fixture',slotSpacingMeters:.75,rowSpacingMeters:1.4,
  minimumCrosswindKmh:12,protectedCrosswindEnergyMultiplier:.96,
  headwindEnergyMultiplier:.985,tailwindEnergyMultiplier:.995,
  shelteredExposureRate:.35,maximumShelteredRows:2,
  rotationDurationSeconds:120,minimumPullerEnergy:25,minimumPullerTeamwork:40,
})
export interface EchelonRiderInput {
  readonly riderId:string
  readonly energy:number
  readonly flat:number
  readonly teamwork:number
}
export interface EchelonPosition {
  readonly riderId:string
  readonly groupId:string
  readonly positionId:string
  readonly row:number
  readonly lane:number
  readonly lateralOffsetMeters:number
  readonly longitudinalOffsetMeters:number
  readonly crosswindShelterLateralOffsetMeters:number
  readonly kind:'puller'|'echelon_sheltered'|'echelon_gutter'|'paceline_sheltered'|'unprotected'
  readonly shelterEnergyMultiplier:number
  readonly exposureRate:number
  readonly frontRiderId:string|null
  readonly rotationOrdinal:number
  readonly roadWidthMeters:number
  readonly lateralFromRightKmh:number
  readonly headwindKmh:number
  readonly tailwindKmh:number
  readonly columnCount:number
}
const policyKeys='headwindEnergyMultiplier,maximumShelteredRows,minimumCrosswindKmh,minimumPullerEnergy,minimumPullerTeamwork,protectedCrosswindEnergyMultiplier,provenance,rotationDurationSeconds,rowSpacingMeters,shelteredExposureRate,slotSpacingMeters,tailwindEnergyMultiplier'
export function validateEchelonReviewPolicy(p:EchelonReviewPolicy){
 if(!p||Object.keys(p).sort().join(',')!==policyKeys||p.provenance!=='synthetic_review_fixture'||
  !Number.isFinite(p.slotSpacingMeters)||p.slotSpacingMeters<.5||p.slotSpacingMeters>1.5||
  !Number.isFinite(p.rowSpacingMeters)||p.rowSpacingMeters<1||p.rowSpacingMeters>2.5||
  !Number.isFinite(p.minimumCrosswindKmh)||p.minimumCrosswindKmh<5||p.minimumCrosswindKmh>30||
  !Number.isFinite(p.protectedCrosswindEnergyMultiplier)||p.protectedCrosswindEnergyMultiplier<.9||p.protectedCrosswindEnergyMultiplier>1||
  !Number.isFinite(p.headwindEnergyMultiplier)||p.headwindEnergyMultiplier<.9||p.headwindEnergyMultiplier>1||
  !Number.isFinite(p.tailwindEnergyMultiplier)||p.tailwindEnergyMultiplier<.9||p.tailwindEnergyMultiplier>1||
  !Number.isFinite(p.shelteredExposureRate)||p.shelteredExposureRate<0||p.shelteredExposureRate>1||
  !Number.isInteger(p.maximumShelteredRows)||p.maximumShelteredRows<1||p.maximumShelteredRows>4||
  !Number.isInteger(p.rotationDurationSeconds)||p.rotationDurationSeconds<60||p.rotationDurationSeconds>600||
  !Number.isFinite(p.minimumPullerEnergy)||p.minimumPullerEnergy<0||p.minimumPullerEnergy>100||
  !Number.isFinite(p.minimumPullerTeamwork)||p.minimumPullerTeamwork<0||p.minimumPullerTeamwork>100)
  throw Error('invalid bounded synthetic echelon policy')
 return true
}
export function validateRoadWidthSegments(segments:readonly RoadWidthSegment[],distanceKm:number){
 if(!Array.isArray(segments)||segments.length<1||segments.length>512||!Number.isFinite(distanceKm)||distanceKm<=0||
  !segments.every((s,i)=>s&&Number.isFinite(s.fromKm)&&Number.isFinite(s.toKm)&&Number.isFinite(s.widthMeters)&&
   s.fromKm===(i?segments[i-1].toKm:0)&&s.toKm>s.fromKm&&s.widthMeters>=.75&&s.widthMeters<=12)||
  segments.at(-1)!.toKm!==distanceKm)throw Error('invalid exact road-width coverage')
 return true
}
export function roadWidthAtCourseKm(segments:readonly RoadWidthSegment[],km:number){
 if(!Number.isFinite(km)||km<0||km>segments.at(-1)!.toKm)throw Error('invalid road-width course position')
 return segments.find(s=>km>=s.fromKm&&km<s.toKm)?.widthMeters??segments.at(-1)!.widthMeters
}
export function buildEchelonFormation(input:{
 groupId:string;riders:readonly EchelonRiderInput[];roadWidthMeters:number;
 lateralFromRightKmh:number;headwindKmh:number;tailwindKmh:number;
 rotationOrdinal:number;policy:EchelonReviewPolicy
}){
 const {groupId,riders,roadWidthMeters,lateralFromRightKmh,headwindKmh,tailwindKmh,rotationOrdinal,policy}=input
 validateEchelonReviewPolicy(policy)
 if(!groupId||!Array.isArray(riders)||riders.length<1||riders.length>200||
  new Set(riders.map(r=>r.riderId)).size!==riders.length||riders.some(r=>!r.riderId||
   ![r.energy,r.flat,r.teamwork].every(Number.isFinite)||r.energy<0||r.energy>100||r.flat<0||r.flat>100||r.teamwork<0||r.teamwork>100)||
  !Number.isFinite(roadWidthMeters)||roadWidthMeters<.75||roadWidthMeters>12||
  ![lateralFromRightKmh,headwindKmh,tailwindKmh].every(Number.isFinite)||Math.abs(lateralFromRightKmh)>50||
  headwindKmh<0||headwindKmh>50||tailwindKmh<0||tailwindKmh>50||
  !Number.isSafeInteger(rotationOrdinal)||rotationOrdinal<0)
  throw Error('invalid echelon formation input')
 const columnCount=Math.max(1,Math.floor(roadWidthMeters/policy.slotSpacingMeters))
 const crosswind=Math.abs(lateralFromRightKmh)>=policy.minimumCrosswindKmh
 const windSide: 'left'|'right'|'none'=crosswind?(lateralFromRightKmh>0?'right':'left'):'none'
 const eligible=riders.filter(r=>r.energy>=policy.minimumPullerEnergy&&r.teamwork>=policy.minimumPullerTeamwork)
  .slice().sort((a,b)=>(b.teamwork*.45+b.flat*.55)-(a.teamwork*.45+a.flat*.55)||a.riderId.localeCompare(b.riderId))
 // Rotation is indexed over a stable, energy-independent roster order. Energy only
 // determines whether the scheduled candidate may pull; it never re-ranks the roster.
 const rotationPool=riders.slice().sort((a,b)=>(b.teamwork*.45+b.flat*.55)-(a.teamwork*.45+a.flat*.55)||a.riderId.localeCompare(b.riderId))
 const scheduled=rotationOrdinal%rotationPool.length
 const front=eligible.length?Array.from({length:rotationPool.length},(_,offset)=>rotationPool[(scheduled+offset)%rotationPool.length])
  .find(r=>eligible.some(candidate=>candidate.riderId===r.riderId))??rotationPool[scheduled]:rotationPool[scheduled]
 const remainder=riders.filter(r=>r.riderId!==front.riderId).slice().sort((a,b)=>(a.teamwork*.45+a.flat*.55)-(b.teamwork*.45+b.flat*.55)||a.riderId.localeCompare(b.riderId))
 const ordered=[front,...remainder],positions:EchelonPosition[]=[],used=new Set<string>()
 const frontLane=crosswind&&windSide==='right'?columnCount-1:0
 const frontLateralOffset=(frontLane-(columnCount-1)/2)*policy.slotSpacingMeters
 for(const [rank,rider] of ordered.entries()){
  const row=crosswind?(rank===0?0:Math.ceil(rank/columnCount)):rank
  const column=crosswind?(rank===0?0:(rank-1)%columnCount):Math.floor((columnCount-1)/2)
  const baseLane=crosswind?Math.min(columnCount-1,column):column
  const lane=crosswind&&windSide==='right'?columnCount-1-baseLane:baseLane
  const lateralOffsetMeters=(lane-(columnCount-1)/2)*policy.slotSpacingMeters
  const crosswindShelterLateralOffsetMeters=crosswind?
   (windSide==='right'?frontLateralOffset-lateralOffsetMeters:lateralOffsetMeters-frontLateralOffset):0
  const positionId=`${groupId}:${row}:${lane}`
  if(used.has(positionId))throw Error('overlapping echelon slots')
  used.add(positionId)
  const inCrosswindShelter=crosswind&&rank>0&&row<=policy.maximumShelteredRows&&
   crosswindShelterLateralOffsetMeters>=policy.slotSpacingMeters*.5
  const inPacelineShelter=!crosswind&&rank>0&&(headwindKmh>=policy.minimumCrosswindKmh||tailwindKmh>=policy.minimumCrosswindKmh)
  const kind:EchelonPosition['kind']=rank===0?'puller':inCrosswindShelter?'echelon_sheltered':
   crosswind?'echelon_gutter':inPacelineShelter?'paceline_sheltered':'unprotected'
  const shelterEnergyMultiplier=inCrosswindShelter?policy.protectedCrosswindEnergyMultiplier:
   inPacelineShelter?(headwindKmh>=policy.minimumCrosswindKmh?policy.headwindEnergyMultiplier:policy.tailwindEnergyMultiplier):1
  positions.push({riderId:rider.riderId,groupId,positionId,row,lane,
   lateralOffsetMeters,longitudinalOffsetMeters:row*policy.rowSpacingMeters,crosswindShelterLateralOffsetMeters,kind,shelterEnergyMultiplier,
   exposureRate:inCrosswindShelter?policy.shelteredExposureRate:1,
   frontRiderId:front.riderId,rotationOrdinal,roadWidthMeters,lateralFromRightKmh,headwindKmh,tailwindKmh,columnCount})
 }
 if(positions.length!==riders.length||new Set(positions.map(p=>p.riderId)).size!==riders.length||
  positions.some(p=>Math.abs(p.lateralOffsetMeters)>roadWidthMeters/2+1e-9||p.longitudinalOffsetMeters<0))
  throw Error('invalid echelon position coverage or road boundary')
 return {groupId,roadWidthMeters,columnCount,windSide,frontRiderId:front.riderId,rotationOrdinal,rotationSlot:scheduled,
  eligibleRiderIds:eligible.map(r=>r.riderId),rotationPoolRiderIds:rotationPool.map(r=>r.riderId),positions}
}
