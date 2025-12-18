// src/ai/types.ts

export interface AIPoint {
  id: string
  label: string
  x: string
  y: string
}

export interface AISegment {
  id: string
  label: string          // ✅ FR8.5：label 对齐
  from: string           // point id
  to: string             // point id
}

export interface AICircle {
  id: string
  label: string          // ✅ FR8.5：label 对齐
  center: string         // point id
  radius: string         // radius expression
}

export interface AIRelation {
  id: string
  type: string
  entities: string[]
}

export interface AIComposite {
  id: string
  type: string
  points: string[]
  segments: string[]
}

export interface AIScenePayload {
  points: AIPoint[]
  segments: AISegment[]
  circles: AICircle[]
  relations: AIRelation[]
  composites: AIComposite[]
}

export interface AIReasoningStep {
  text: string
}

export interface AIExpression {
  expr: string
}

/**
 * FR8.5：AI 建议的新关系（双表示）
 */
export interface AIRelationSuggestion {
  type: string

  /** 几何系统使用的真实 entity id（如 S_2, S_5） */
  entityIds: string[]

  /** UI 展示给用户的 label（如 AB, CD） */
  displayLabels: string[]
}

export interface AIReasoningResult {
  steps: AIReasoningStep[]
  expressions: AIExpression[]
  newRelations: AIRelationSuggestion[]
}
