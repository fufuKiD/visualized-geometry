// tests/relations.detect.spec.ts
import { describe, it, expect } from "vitest";

import { createPoint } from "../src/core/geometry/point";
import { createSegment } from "../src/core/geometry/segment";
import type { GeometryScene } from "../src/core/geometry/types";
import {
  detectDeterministicRelations,
  type BasicRelation,
} from "../src/core/geometry/relation-detect";

// 空场景工具
function createEmptyScene(): GeometryScene {
  return {
    points: {},
    segments: {},
    circles: {},
    relations: {},
    composites: {},
  };
}

function filterByKind<K extends BasicRelation["kind"]>(
  rels: BasicRelation[],
  kind: K
): Extract<BasicRelation, { kind: K }>[] {
  return rels.filter((r) => r.kind === kind) as Extract<
    BasicRelation,
    { kind: K }
  >[];
}


describe("Deterministic geometry relations (FR6)", () => {
  it("检测矩形中的平行 / 垂直 / 等长关系", () => {
    const scene = createEmptyScene();

    // A(0,0), B(2,0), C(2,1), D(0,1) 组成一个 2x1 矩形
    const A = createPoint({ xExpr: "0", yExpr: "0" });
    const B = createPoint({ xExpr: "2", yExpr: "0" });
    const C = createPoint({ xExpr: "2", yExpr: "1" });
    const D = createPoint({ xExpr: "0", yExpr: "1" });

    scene.points[A.id] = A;
    scene.points[B.id] = B;
    scene.points[C.id] = C;
    scene.points[D.id] = D;

    const AB = createSegment({ startPointId: A.id, endPointId: B.id });
    const BC = createSegment({ startPointId: B.id, endPointId: C.id });
    const CD = createSegment({ startPointId: C.id, endPointId: D.id });
    const DA = createSegment({ startPointId: D.id, endPointId: A.id });

    scene.segments[AB.id] = AB;
    scene.segments[BC.id] = BC;
    scene.segments[CD.id] = CD;
    scene.segments[DA.id] = DA;

    const rels = detectDeterministicRelations(scene);

    const parallels = filterByKind(rels, "parallel");
    const perpendiculars = filterByKind(rels, "perpendicular");
    const equalLengths = filterByKind(rels, "equal_length");

    const sortedPair = (ids: string[]) => [...ids].sort().join(",");

    // 平行：AB ∥ CD, BC ∥ DA
    const parallelKeys = parallels.map((r) =>
      sortedPair(r.segmentIds)
    );
    expect(parallelKeys).toContain(sortedPair([AB.id, CD.id]));
    expect(parallelKeys).toContain(sortedPair([BC.id, DA.id]));

    // 垂直：AB⟂BC, BC⟂CD, CD⟂DA, DA⟂AB
    const perpKeys = perpendiculars.map((r) =>
      sortedPair(r.segmentIds)
    );
    const expectedPerp = [
      [AB.id, BC.id],
      [BC.id, CD.id],
      [CD.id, DA.id],
      [DA.id, AB.id],
    ].map(sortedPair);
    for (const key of expectedPerp) {
      expect(perpKeys).toContain(key);
    }

    // 等长：AB = CD, BC = DA
    const equalKeys = equalLengths.map((r) =>
      sortedPair(r.segmentIds)
    );
    expect(equalKeys).toContain(sortedPair([AB.id, CD.id]));
    expect(equalKeys).toContain(sortedPair([BC.id, DA.id]));
  });

  it("检测三点共线", () => {
    const scene = createEmptyScene();

    const P = createPoint({ xExpr: "0", yExpr: "0" });
    const Q = createPoint({ xExpr: "1", yExpr: "1" });
    const R = createPoint({ xExpr: "2", yExpr: "2" });
    const S = createPoint({ xExpr: "0", yExpr: "1" }); // 不共线

    scene.points[P.id] = P;
    scene.points[Q.id] = Q;
    scene.points[R.id] = R;
    scene.points[S.id] = S;

    const rels = detectDeterministicRelations(scene);
    const collinears = filterByKind(rels, "collinear");

    const key = (ids: string[]) => [...ids].sort().join(",");
    const target = key([P.id, Q.id, R.id]);
    const bad = key([P.id, Q.id, S.id]);

    const hasPQR = collinears.some((r) => key(r.pointIds) === target);
    const hasPQS = collinears.some((r) => key(r.pointIds) === bad);

    expect(hasPQR).toBe(true);
    expect(hasPQS).toBe(false);
  });

  it("检测三线段共点", () => {
    const scene = createEmptyScene();

    // 三条线段在原点 (0,0) 相交：
    // s1: 水平, s2: 竖直, s3: 对角线
    const A = createPoint({ xExpr: "-1", yExpr: "0" });
    const B = createPoint({ xExpr: "1", yExpr: "0" });
    const C = createPoint({ xExpr: "0", yExpr: "-1" });
    const D = createPoint({ xExpr: "0", yExpr: "1" });
    const E = createPoint({ xExpr: "-1", yExpr: "-1" });
    const F = createPoint({ xExpr: "1", yExpr: "1" });

    scene.points[A.id] = A;
    scene.points[B.id] = B;
    scene.points[C.id] = C;
    scene.points[D.id] = D;
    scene.points[E.id] = E;
    scene.points[F.id] = F;

    const s1 = createSegment({ startPointId: A.id, endPointId: B.id });
    const s2 = createSegment({ startPointId: C.id, endPointId: D.id });
    const s3 = createSegment({ startPointId: E.id, endPointId: F.id });

    scene.segments[s1.id] = s1;
    scene.segments[s2.id] = s2;
    scene.segments[s3.id] = s3;

    const rels = detectDeterministicRelations(scene);
    const concurrents = filterByKind(rels, "concurrent");

    const key = (ids: string[]) => [...ids].sort().join(",");
    const target = key([s1.id, s2.id, s3.id]);

    const hasConcurrent = concurrents.some(
      (r) => key(r.segmentIds) === target
    );
    expect(hasConcurrent).toBe(true);
  });
});
