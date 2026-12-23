"use client";

import {
  FaceLandmarker,
  FilesetResolver,
  type FaceLandmarkerResult,
  type NormalizedLandmark,
} from "@mediapipe/tasks-vision";

export interface FacePose {
  pitch: number; // degrees (+ up / - down)
  yaw: number; // degrees (+ right / - left)
  roll: number; // degrees
}

export interface IrisVector {
  leftX: number; // -1..1 within left eye socket
  leftY: number; // -1..1
  rightX: number; // -1..1 within right eye socket
  rightY: number; // -1..1
  gazeX: number; // averaged -1..1
  gazeY: number; // averaged -1..1
}

export interface FaceSomaticSignals {
  browTension: number; // 0-100
  jawBracing: number; // 0-100
  eyeStrain: number; // 0-100
  blinkRatePerMin: number;
  gazeStability: number; // 0-100
  facialTension: number; // 0-100
  calmness: number; // 0-100
}

export interface FaceFrameTelemetry {
  detected: boolean;
  landmarks: NormalizedLandmark[];
  pose: FacePose;
  iris: IrisVector;
  signals: FaceSomaticSignals;
}

let cachedLandmarkerPromise: Promise<FaceLandmarker> | null = null;

/**
 * Loads MediaPipe FaceLandmarker 100% offline from local /mediapipe/wasm
 * and /mediapipe/models/face_landmarker.task (zero external CDN requests).
 */
export async function getLocalFaceLandmarker(): Promise<FaceLandmarker> {
  if (cachedLandmarkerPromise) return cachedLandmarkerPromise;

  cachedLandmarkerPromise = (async () => {
    const filesetResolver = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
    try {
      return await FaceLandmarker.createFromOptions(filesetResolver, {
        baseOptions: {
          modelAssetPath: "/mediapipe/models/face_landmarker.task",
          delegate: "GPU",
        },
        runningMode: "VIDEO",
        numFaces: 1,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
        minFaceDetectionConfidence: 0.45,
        minFacePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      });
    } catch {
      // Fallback cleanly to CPU delegate if WebGL/GPU context unavailable
      return await FaceLandmarker.createFromOptions(filesetResolver, {
        baseOptions: {
          modelAssetPath: "/mediapipe/models/face_landmarker.task",
          delegate: "CPU",
        },
        runningMode: "VIDEO",
        numFaces: 1,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
      });
    }
  })();

  cachedLandmarkerPromise.catch(() => {
    cachedLandmarkerPromise = null;
  });

  return cachedLandmarkerPromise;
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function extractPoseFromMatrix(matrixData?: number[]): FacePose {
  if (!matrixData || matrixData.length < 16) {
    return { pitch: 0, yaw: 0, roll: 0 };
  }
  // MediaPipe returns a 4x4 column-major matrix
  const m00 = matrixData[0];
  const m10 = matrixData[1];
  const m20 = matrixData[2];
  const m21 = matrixData[6];
  const m22 = matrixData[10];

  const radToDeg = 180 / Math.PI;
  const pitch = Math.atan2(m21, m22) * radToDeg;
  const yaw = Math.atan2(-m20, Math.sqrt(m21 * m21 + m22 * m22)) * radToDeg;
  const roll = Math.atan2(m10, m00) * radToDeg;

  return {
    pitch: Number(clamp(pitch, -60, 60).toFixed(1)),
    yaw: Number(clamp(yaw, -60, 60).toFixed(1)),
    roll: Number(clamp(roll, -45, 45).toFixed(1)),
  };
}

function extractIrisVector(lm: NormalizedLandmark[]): IrisVector {
  if (lm.length < 478) {
    return { leftX: 0, leftY: 0, rightX: 0, rightY: 0, gazeX: 0, gazeY: 0 };
  }

  // Right eye socket corners (33 outer, 133 inner), upper (159), lower (145), iris center (468)
  const rOuter = lm[33];
  const rInner = lm[133];
  const rTop = lm[159];
  const rBot = lm[145];
  const rIris = lm[468];

  const rWidth = Math.max(0.001, Math.abs(rInner.x - rOuter.x));
  const rHeight = Math.max(0.001, Math.abs(rBot.y - rTop.y));
  const rCx = (rOuter.x + rInner.x) / 2;
  const rCy = (rTop.y + rBot.y) / 2;
  const rightX = clamp(((rIris.x - rCx) / (rWidth * 0.35)) * -1, -1, 1);
  const rightY = clamp((rIris.y - rCy) / (rHeight * 0.45), -1, 1);

  // Left eye socket corners (362 inner, 263 outer), upper (386), lower (374), iris center (473)
  const lInner = lm[362];
  const lOuter = lm[263];
  const lTop = lm[386];
  const lBot = lm[374];
  const lIris = lm[473];

  const lWidth = Math.max(0.001, Math.abs(lOuter.x - lInner.x));
  const lHeight = Math.max(0.001, Math.abs(lBot.y - lTop.y));
  const lCx = (lInner.x + lOuter.x) / 2;
  const lCy = (lTop.y + lBot.y) / 2;
  const leftX = clamp(((lIris.x - lCx) / (lWidth * 0.35)) * -1, -1, 1);
  const leftY = clamp((lIris.y - lCy) / (lHeight * 0.45), -1, 1);

  return {
    leftX: Number(leftX.toFixed(2)),
    leftY: Number(leftY.toFixed(2)),
    rightX: Number(rightX.toFixed(2)),
    rightY: Number(rightY.toFixed(2)),
    gazeX: Number(((leftX + rightX) / 2).toFixed(2)),
    gazeY: Number(((leftY + rightY) / 2).toFixed(2)),
  };
}

export class FaceTelemetrySession {
  private blinkTimestamps: number[] = [];
  private wasBlinking = false;
  private gazeHistory: { x: number; y: number }[] = [];

  // Running session aggregates for saving into check-in ProsodyMetrics
  private browSamples: number[] = [];
  private jawSamples: number[] = [];
  private tensionSamples: number[] = [];
  private stabilitySamples: number[] = [];
  private calmnessSamples: number[] = [];
  private pitchSamples: number[] = [];
  private yawSamples: number[] = [];

  reset() {
    this.blinkTimestamps = [];
    this.wasBlinking = false;
    this.gazeHistory = [];
    this.browSamples = [];
    this.jawSamples = [];
    this.tensionSamples = [];
    this.stabilitySamples = [];
    this.calmnessSamples = [];
    this.pitchSamples = [];
    this.yawSamples = [];
  }

  getGazePath() {
    return this.gazeHistory;
  }

  process(result: FaceLandmarkerResult, nowMs: number): FaceFrameTelemetry {
    const landmarks = result.faceLandmarks?.[0] || [];
    if (landmarks.length === 0) {
      return {
        detected: false,
        landmarks: [],
        pose: { pitch: 0, yaw: 0, roll: 0 },
        iris: { leftX: 0, leftY: 0, rightX: 0, rightY: 0, gazeX: 0, gazeY: 0 },
        signals: {
          browTension: 0,
          jawBracing: 0,
          eyeStrain: 0,
          blinkRatePerMin: 0,
          gazeStability: 0,
          facialTension: 0,
          calmness: 0,
        },
      };
    }

    const pose = extractPoseFromMatrix(result.facialTransformationMatrixes?.[0]?.data);
    const iris = extractIrisVector(landmarks);

    // Map 52 ARKit blendshapes
    const bs = new Map<string, number>();
    const cats = result.faceBlendshapes?.[0]?.categories || [];
    for (const c of cats) {
      bs.set(c.categoryName, c.score);
    }
    const g = (name: string) => bs.get(name) || 0;

    // Blink detection (rolling 60s window)
    const blinkScore = (g("eyeBlinkLeft") + g("eyeBlinkRight")) / 2;
    if (blinkScore > 0.45 && !this.wasBlinking) {
      this.wasBlinking = true;
      this.blinkTimestamps.push(nowMs);
    } else if (blinkScore < 0.25) {
      this.wasBlinking = false;
    }
    const cutoff = nowMs - 60000;
    this.blinkTimestamps = this.blinkTimestamps.filter((t) => t >= cutoff);
    const blinkRatePerMin = this.blinkTimestamps.length;

    // Somatic muscle signals (0-100)
    const browRaw =
      ((g("browDownLeft") + g("browDownRight")) * 0.65 + g("browInnerUp") * 0.45) * 140;
    const browTension = Math.round(clamp(browRaw, 0, 100));

    const jawRaw =
      ((g("mouthPressLeft") + g("mouthPressRight")) * 0.7 +
        g("mouthShrugLower") * 0.35 +
        (g("mouthStretchLeft") + g("mouthStretchRight")) * 0.3 +
        g("mouthPucker") * 0.25) *
      135;
    const jawBracing = Math.round(clamp(jawRaw, 0, 100));

    const eyeStrainRaw =
      ((g("eyeSquintLeft") + g("eyeSquintRight")) * 0.6 +
        (g("eyeWideLeft") + g("eyeWideRight")) * 0.45) *
      130;
    const eyeStrain = Math.round(clamp(eyeStrainRaw, 0, 100));

    // Gaze stability from rolling 35-sample variance
    this.gazeHistory.push({ x: iris.gazeX, y: iris.gazeY });
    if (this.gazeHistory.length > 42) this.gazeHistory.shift();

    let gazeStability = 88;
    if (this.gazeHistory.length > 5) {
      const mx =
        this.gazeHistory.reduce((s, p) => s + p.x, 0) / this.gazeHistory.length;
      const my =
        this.gazeHistory.reduce((s, p) => s + p.y, 0) / this.gazeHistory.length;
      const spread = Math.sqrt(
        this.gazeHistory.reduce((s, p) => s + (p.x - mx) ** 2 + (p.y - my) ** 2, 0) /
          this.gazeHistory.length
      );
      gazeStability = Math.round(clamp(100 - spread * 105, 18, 99));
    }

    const blinkExcess = Math.max(0, blinkRatePerMin - 22) * 1.4;
    const facialTension = Math.round(
      clamp(browTension * 0.42 + jawBracing * 0.38 + eyeStrain * 0.2 + blinkExcess, 4, 98)
    );
    const calmness = Math.round(
      clamp(100 - facialTension * 0.68 - (100 - gazeStability) * 0.28, 8, 98)
    );

    this.browSamples.push(browTension);
    this.jawSamples.push(jawBracing);
    this.tensionSamples.push(facialTension);
    this.stabilitySamples.push(gazeStability);
    this.calmnessSamples.push(calmness);
    this.pitchSamples.push(pose.pitch);
    this.yawSamples.push(pose.yaw);

    return {
      detected: true,
      landmarks,
      pose,
      iris,
      signals: {
        browTension,
        jawBracing,
        eyeStrain,
        blinkRatePerMin,
        gazeStability,
        facialTension,
        calmness,
      },
    };
  }

  getSummary() {
    const avg = (arr: number[]) =>
      arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : undefined;
    const avgFloat = (arr: number[]) =>
      arr.length
        ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1))
        : undefined;

    return {
      facialTensionIndex: avg(this.tensionSamples),
      gazeStabilityIndex: avg(this.stabilitySamples),
      browTensionAvg: avg(this.browSamples),
      jawBracingAvg: avg(this.jawSamples),
      blinkRatePerMin: this.blinkTimestamps.length,
      calmnessIndex: avg(this.calmnessSamples),
      headPitchAvg: avgFloat(this.pitchSamples),
      headYawAvg: avgFloat(this.yawSamples),
    };
  }
}

/**
 * Draws the futuristic cyan/emerald 3D face mesh + iris reticles onto the live video overlay.
 */
export function drawFaceMeshOverlay(
  ctx: CanvasRenderingContext2D,
  landmarks: NormalizedLandmark[],
  width: number,
  height: number,
  tensionLevel: number
) {
  ctx.clearRect(0, 0, width, height);
  if (!landmarks.length) return;

  // Mirror X coordinate to match mirrored webcam feed
  const px = (i: number) => (1 - landmarks[i].x) * width;
  const py = (i: number) => landmarks[i].y * height;

  // Warm cozy neutral palette (linen, oat sand, muted terracotta clay)
  const primaryHue =
    tensionLevel >= 65
      ? "200, 142, 127"
      : tensionLevel >= 42
        ? "217, 194, 165"
        : "239, 234, 225";

  // 1. Delicate tesselation wireframe mesh
  ctx.strokeStyle = `rgba(${primaryHue}, 0.14)`;
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  for (const conn of FaceLandmarker.FACE_LANDMARKS_TESSELATION) {
    ctx.moveTo(px(conn.start), py(conn.start));
    ctx.lineTo(px(conn.end), py(conn.end));
  }
  ctx.stroke();

  // 2. Refined facial contours (oval, brows, lips)
  ctx.strokeStyle = `rgba(${primaryHue}, 0.4)`;
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  const contourSets = [
    FaceLandmarker.FACE_LANDMARKS_FACE_OVAL,
    FaceLandmarker.FACE_LANDMARKS_LEFT_EYEBROW,
    FaceLandmarker.FACE_LANDMARKS_RIGHT_EYEBROW,
    FaceLandmarker.FACE_LANDMARKS_LIPS,
  ];
  for (const set of contourSets) {
    for (const conn of set) {
      ctx.moveTo(px(conn.start), py(conn.start));
      ctx.lineTo(px(conn.end), py(conn.end));
    }
  }
  ctx.stroke();

  // 3. Soft eucalyptus sage eye sockets + warm linen iris rings
  ctx.strokeStyle = "rgba(168, 177, 157, 0.62)";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (const set of [
    FaceLandmarker.FACE_LANDMARKS_LEFT_EYE,
    FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE,
  ]) {
    for (const conn of set) {
      ctx.moveTo(px(conn.start), py(conn.start));
      ctx.lineTo(px(conn.end), py(conn.end));
    }
  }
  ctx.stroke();

  // Minimal iris reticles (468 & 473)
  if (landmarks.length >= 478) {
    for (const idx of [468, 473]) {
      const ix = px(idx);
      const iy = py(idx);
      ctx.strokeStyle = "rgba(239, 234, 225, 0.72)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(ix, iy, 5.8, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "rgba(168, 177, 157, 0.9)";
      ctx.beginPath();
      ctx.arc(ix, iy, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * Draws the miniature isolated 3D wireframe head in panel "01 / FACE MESH".
 */
export function drawMiniWireframeMesh(
  ctx: CanvasRenderingContext2D,
  landmarks: NormalizedLandmark[],
  width: number,
  height: number
) {
  ctx.clearRect(0, 0, width, height);
  if (!landmarks.length) return;

  // Compute bounding box so face centers cleanly in mini panel
  let minX = 1,
    maxX = 0,
    minY = 1,
    maxY = 0;
  for (let i = 0; i < Math.min(landmarks.length, 468); i++) {
    const l = landmarks[i];
    if (l.x < minX) minX = l.x;
    if (l.x > maxX) maxX = l.x;
    if (l.y < minY) minY = l.y;
    if (l.y > maxY) maxY = l.y;
  }

  const span = Math.max(0.05, Math.max(maxX - minX, maxY - minY));
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const scale = Math.min(width, height) * 0.78 / span;

  const mx = (i: number) => width / 2 + (cx - landmarks[i].x) * scale;
  const my = (i: number) => height / 2 + (landmarks[i].y - cy) * scale;

  ctx.strokeStyle = "rgba(228, 228, 231, 0.25)";
  ctx.lineWidth = 0.55;
  ctx.beginPath();
  for (let k = 0; k < FaceLandmarker.FACE_LANDMARKS_TESSELATION.length; k += 2) {
    const conn = FaceLandmarker.FACE_LANDMARKS_TESSELATION[k];
    ctx.moveTo(mx(conn.start), my(conn.start));
    ctx.lineTo(mx(conn.end), my(conn.end));
  }
  ctx.stroke();

  // Key landmark nodes
  ctx.fillStyle = "rgba(167, 243, 208, 0.8)";
  for (const idx of [1, 33, 133, 362, 263, 61, 291, 152, 10, 468, 473]) {
    if (landmarks[idx]) {
      ctx.beginPath();
      ctx.arc(mx(idx), my(idx), 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
