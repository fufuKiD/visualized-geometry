// src/stores/geometry.ts
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { evaluate } from 'mathjs'

const ALLOWED_EXPR_REGEX = /^[0-9+\-*/^()., _a-zA-Z]+$/
const MAX_EXPR_LENGTH = 50

export interface Point {
  id: string
  x: number
  y: number
  originalX: string
  originalY: string
}

interface ValidateOk {
  ok: true
  value: number
}

interface ValidateFail {
  ok: false
  message: string
}

type ValidateResult = ValidateOk | ValidateFail

interface AddPointOk {
  ok: true
}

interface AddPointFail {
  ok: false
  field: 'x' | 'y'
  message: string
}

export type AddPointResult = AddPointOk | AddPointFail

function validateExpression(expr: string): ValidateResult {
  const trimmed = (expr || '').trim()

  if (!trimmed) {
    return { ok: false, message: '请输入表达式，例如 sqrt(2) 或 1/2' }
  }

  if (trimmed.length > MAX_EXPR_LENGTH) {
    return { ok: false, message: '表达式过长，请简化后再试（最多 50 个字符）' }
  }

  if (!ALLOWED_EXPR_REGEX.test(trimmed)) {
    return {
      ok: false,
      message: '表达式包含不支持的字符，仅支持数字、运算符和常见函数（如 sqrt、pi）'
    }
  }

  let value: unknown
  try {
    value = evaluate(trimmed)
  } catch {
    return {
      ok: false,
      message: '表达式无法解析，请检查括号是否匹配、函数名是否正确'
    }
  }

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return {
      ok: false,
      message: '表达式结果不是有限数值，请检查是否有非法运算'
    }
  }

  return { ok: true, value }
}

export const useGeometryStore = defineStore('geometry', () => {
  const points = ref<Point[]>([])
  const nextId = ref(1)

  function addPointFromInput(inputX: string, inputY: string): AddPointResult {
    const xCheck = validateExpression(inputX)
    if (xCheck.ok === false) {
      return { ok: false, field: 'x', message: xCheck.message }
    }

    const yCheck = validateExpression(inputY)
    if (yCheck.ok === false) {
      return { ok: false, field: 'y', message: yCheck.message }
    }

    const id = `P${nextId.value++}`

    points.value.push({
      id,
      x: xCheck.value,
      y: yCheck.value,
      originalX: inputX.trim(),
      originalY: inputY.trim()
    })

    return { ok: true }
  }

  function clearAll(): void {
    points.value = []
    nextId.value = 1
  }

  return {
    points,
    addPointFromInput,
    clearAll
  }
})
