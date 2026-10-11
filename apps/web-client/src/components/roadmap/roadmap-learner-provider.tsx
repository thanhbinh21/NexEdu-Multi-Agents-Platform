'use client';
import {createContext,useContext,useEffect,type ReactNode} from 'react';
import {useAppSelector} from '@/lib/redux/hooks';
import {useRoadmapLearner} from './use-roadmap-learner';
import {useRoadmapDraftOwner} from './roadmap-draft-provider';
import {hasDirtyRoadmapDrafts} from './roadmap-draft-state';
import type {ItemDraft} from './roadmap-draft-state';
export type {ItemDraft} from './roadmap-draft-state';
export const progressLabels={NOT_STARTED:'Chưa bắt đầu',LEARNING:'Đang học',REVIEWED:'Đã ôn',COMPLETED:'Đã hoàn thành'};
type Context=ReturnType<typeof useRoadmapLearner>&{drafts:Map<string,ItemDraft>;sessionKey:string};
const LearnerContext=createContext<Context|null>(null);
export function RoadmapLearnerProvider({roadmapId,children}:{roadmapId:string;children:ReactNode}){
 const actor=useAppSelector(state=>state.auth.user?.id??'guest');
 const sessionKey=actor+':'+roadmapId;
 return <LearnerScope key={sessionKey} roadmapId={roadmapId} sessionKey={sessionKey}>{children}</LearnerScope>;
}
function LearnerScope({roadmapId,sessionKey,children}:{roadmapId:string;sessionKey:string;children:ReactNode}){
 const learner=useRoadmapLearner(roadmapId);const drafts=useRoadmapDraftOwner().forRoadmap(roadmapId);
 const markDirty=learner.markDirty;
 useEffect(()=>{markDirty(hasDirtyRoadmapDrafts(drafts.values()));},[drafts,markDirty]);
 return <LearnerContext.Provider value={{...learner,drafts,sessionKey}}>{children}</LearnerContext.Provider>;
}
export function useLearnerContext(){return useContext(LearnerContext);}
export function useRequiredLearner(){const value=useLearnerContext();if(!value)throw new Error('RoadmapLearnerProvider required');return value;}
