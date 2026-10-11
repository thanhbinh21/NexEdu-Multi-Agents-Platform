'use client';
import type {RoadmapPlacement} from '@lms/types';
import {progressLabels,useRequiredLearner} from './roadmap-learner-provider';
export function PlacementLearningState({placement}:{placement:RoadmapPlacement}){
 const {progress}=useRequiredLearner();if(!progress)return null;
 return <p className="text-sm text-muted-foreground">{progressLabels[progress.statuses[placement.itemId]??'NOT_STARTED']}{progress.skippedPlacementIds.includes(placement.id)?' · Bỏ qua tại đây':''}{progress.notes[placement.id]?' · Có ghi chú riêng':''}</p>;
}
