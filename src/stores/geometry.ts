// src/stores/geometry.ts
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { evaluate } from 'mathjs'

const ALLOWED_EXPR_REGEX = /^[0-9+\-*/^()., _a-zA-Z]+$/
const MAX_EXPR_LENGTH = 50

// 点的数据结构
export interface Point {
  id: string
  x: number
  y: number
  originalX: string
  originalY: string
}

// 线段的数据结构
export interface Line {
  id: string
  x1: number
  y1: number
  x2: number
  y2: number
  originalX1: string
  originalY1: string
  originalX2: string
  originalY2: string
}

// 圆的数据结构
export interface Circle {
  id: string
  x: number
  y: number
  r: number
  originalX: string
  originalY: string
  originalR: string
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

// 点创建的返回类型
interface AddPointOk {
  ok: true
}

interface AddPointFail {
  ok: false
  field: 'x' | 'y'
  message: string
}

export type AddPointResult = AddPointOk | AddPointFail

// 线段创建的返回类型
interface AddLineOk {
  ok: true
}

interface AddLineFail {
  ok: false
  message: string
}

export type AddLineResult = AddLineOk | AddLineFail

// 点创建的返回类型
interface AddCircleOk {
  ok: true
}

interface AddCircleFail {
  ok: false
  message: string
}

export type AddCircleResult = AddCircleOk | AddCircleFail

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

// 几何总仓库
export const useGeometryStore = defineStore('geometry', () => {
  const points = ref<Point[]>([])
  const lines = ref<Line[]>([])
  const circles = ref<Circle[]>([])

  const nextPointId = ref(1)
  const nextLineId = ref(1)
  const nextCircleId = ref(1)

  // 从输入创建点
  function addPointFromInput(inputX: string, inputY: string): AddPointResult {
    const xCheck = validateExpression(inputX)
    if (xCheck.ok === false) {
      return { ok: false, field: 'x', message: xCheck.message }
    }

    const yCheck = validateExpression(inputY)
    if (yCheck.ok === false) {
      return { ok: false, field: 'y', message: yCheck.message }
    }

    const id = `P${nextPointId.value++}`

    points.value.push({
      id,
      x: xCheck.value,
      y: yCheck.value,
      originalX: inputX.trim(),
      originalY: inputY.trim()
    })

    return { ok: true }
  }

  // 从输入创建线段
  function addLineFromInput(
    x1Input: string,
    y1Input: string,
    x2Input: string,
    y2Input: string
  ): AddLineResult {
    const x1Check = validateExpression(x1Input)
    const y1Check = validateExpression(y1Input)
    const x2Check = validateExpression(x2Input)
    const y2Check = validateExpression(y2Input)

    if (x1Check.ok === false || y1Check.ok === false || x2Check.ok === false || y2Check.ok === false) {
      return {
        ok: false,
        message: '线段端点的表达式有误，请检查四个坐标的输入'
      }
    }

    const id = `L${nextLineId.value++}`

    lines.value.push({
      id,
      x1: x1Check.value,
      y1: y1Check.value,
      x2: x2Check.value,
      y2: y2Check.value,
      originalX1: x1Input.trim(),
      originalY1: y1Input.trim(),
      originalX2: x2Input.trim(),
      originalY2: y2Input.trim()
    })

    return { ok: true }
  }

  // 从输入创建圆
  function addCircleFromInput(
    xInput: string,
    yInput: string,
    rInput: string
    ): AddCircleResult {
    const xCheck = validateExpression(xInput)
    const yCheck = validateExpression(yInput)
    const rCheck = validateExpression(rInput)

    if (xCheck.ok === false || yCheck.ok === false || rCheck.ok === false) {
      return {
        ok: false,
        message: '圆心坐标或半径表达式无效，请检查输入'
      }
    }

    if (rCheck.value <= 0) {
      return {
        ok: false,
        message: '半径必须为正数'
      }
    }

    const id = `C${nextCircleId.value++}`

    circles.value.push({
      id,
      x: xCheck.value,
      y: yCheck.value,
      r: rCheck.value,
      originalX: xInput.trim(),
      originalY: yInput.trim(),
      originalR: rInput.trim()
    })

    return { ok: true }
  }
  // 清空
  function clearAll(): void {
    points.value = []
    lines.value = []
    circles.value = []

    nextPointId.value = 1
    nextLineId.value = 1
    nextCircleId.value = 1
  }

  return {
    points,
    lines,
    circles,
    addPointFromInput,
    addLineFromInput,
    addCircleFromInput,
    clearAll
  }
})
