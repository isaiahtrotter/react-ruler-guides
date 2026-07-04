"use client"

// Ruler.tsx
// Illustrator-style ruler component for React, with draggable guide lines.

import React, {
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
} from "react"

// ─── Constants ────────────────────────────────────────────────────────────────

const RULER_THICKNESS = 20
const GUIDE_COLOR = "#5A7FF7"
const GUIDE_HOVER_COLOR = "#4AFFFF"
const GUIDE_LABEL_COLOR = "#EC63F8"
const CURSOR_LINE_COLOR = "rgba(180,180,180,0.7)"
const FONT = `9px/1 "SF Mono", "Menlo", "Consolas", monospace`
const GUIDE_HIT_BUFFER = 8
const MARKER_SIZE = 6

// ─── Theme ────────────────────────────────────────────────────────────────────

interface RulerTheme {
    bg: string
    border: string
    tickColor: string
    labelColor: string
    cornerBg: string
}

const DARK_THEME: RulerTheme = {
    bg: "#2b2b2b",
    border: "#1a1a1a",
    tickColor: "#999999",
    labelColor: "#999999",
    cornerBg: "#222222",
}

const LIGHT_THEME: RulerTheme = {
    bg: "#f0f0f0",
    border: "#cccccc",
    tickColor: "#888888",
    labelColor: "#666666",
    cornerBg: "#e0e0e0",
}

// ─── SVG / cursor strings ─────────────────────────────────────────────────────

const CURSOR_SVG = `<svg width="13" height="18" viewBox="0 0 13 18" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M11.793 12.5H5.30664L5.16406 12.6299L0.5 16.8691V1.20703L11.793 12.5Z" fill="black" stroke="white"/></svg>`
const HOVER_CURSOR_SVG = `<svg width="20" height="27" viewBox="0 0 20 27" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M11.793 12.5H5.30664L5.16406 12.6299L0.5 16.8691V1.20703L11.793 12.5Z" fill="black" stroke="white"/><rect x="12" y="20" width="2" height="2" fill="black"/><rect x="7" y="16" width="2" height="2" fill="black"/><rect x="17" y="16" width="2" height="2" fill="black"/><rect x="17" y="24" width="2" height="2" fill="black"/><rect x="7" y="24" width="2" height="2" fill="black"/><rect x="8.5" y="17.5" width="9" height="7" stroke="#494949"/><rect x="7" y="18" width="1" height="6" fill="white"/><rect x="6" y="24" width="1" height="2" fill="white"/><rect x="6" y="26" width="3" height="1" fill="white"/><rect x="6" y="15" width="1" height="3" fill="white"/><rect x="7" y="15" width="2" height="1" fill="white"/><rect x="9" y="16" width="8" height="1" fill="white"/><rect x="17" y="15" width="3" height="1" fill="white"/><rect x="19" y="16" width="1" height="2" fill="white"/><rect x="18" y="18" width="1" height="6" fill="white"/><rect x="19" y="24" width="1" height="3" fill="white"/><rect x="17" y="26" width="2" height="1" fill="white"/><rect x="9" y="25" width="8" height="1" fill="white"/></svg>`
const MARKER_SVG = `<svg width="6" height="6" viewBox="0 0 6 6" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="1" y="1" width="4" height="4" fill="#A0A0A0"/><rect x="2" y="2" width="2" height="2" fill="black"/><rect x="4" y="4" width="1" height="1" fill="black"/><rect x="1" y="1" width="1" height="1" fill="black"/><rect x="1" width="1" height="1" fill="#A0A0A0"/><rect y="1" width="1" height="1" fill="#A0A0A0"/><rect y="4" width="1" height="1" fill="#A0A0A0"/><rect x="1" y="5" width="1" height="1" fill="#A0A0A0"/><rect x="4" y="5" width="1" height="1" fill="#A0A0A0"/><rect x="5" y="4" width="1" height="1" fill="#A0A0A0"/><rect x="4" width="1" height="1" fill="#A0A0A0"/><rect x="5" y="1" width="1" height="1" fill="#A0A0A0"/><rect x="1" y="4" width="1" height="1" fill="black"/><rect x="4" y="1" width="1" height="1" fill="black"/></svg>`
const MARKER_DATA_URI = `data:image/svg+xml,${encodeURIComponent(MARKER_SVG)}`

function svgToCursorUrl(svg: string, hx = 0, hy = 0): string {
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${hx} ${hy}, default`
}
const DEFAULT_CURSOR = svgToCursorUrl(CURSOR_SVG)
const GUIDE_HOVER_CURSOR = svgToCursorUrl(HOVER_CURSOR_SVG)

// ─── Types ────────────────────────────────────────────────────────────────────

type Axis = "horizontal" | "vertical"

interface Guide {
    id: number
    axis: Axis
    position: number
}

interface PendingGuide {
    axis: Axis
    position: number
}

// ─── Layout helper ────────────────────────────────────────────────────────────

interface RulerLayout {
    canvasTop: number
    canvasLeft: number
    canvasRight: number
    canvasBottom: number
    hRulerStyle: React.CSSProperties | null
    vRulerStyle: React.CSSProperties | null
    cornerStyle: React.CSSProperties | null
}

function computeLayout(
    totalW: number,
    totalH: number,
    showH: boolean,
    hPos: "top" | "bottom",
    showV: boolean,
    vPos: "left" | "right"
): RulerLayout {
    const T = RULER_THICKNESS

    const canvasTop = showH && hPos === "top" ? T : 0
    const canvasBottom = showH && hPos === "bottom" ? T : 0
    const canvasLeft = showV && vPos === "left" ? T : 0
    const canvasRight = showV && vPos === "right" ? T : 0

    const canvasW = totalW - canvasLeft - canvasRight
    const canvasH = totalH - canvasTop - canvasBottom

    let hRulerStyle: React.CSSProperties | null = null
    if (showH) {
        hRulerStyle = {
            position: "absolute",
            left: canvasLeft,
            right: canvasRight,
            width: canvasW,
            height: T,
            ...(hPos === "top" ? { top: 0 } : { bottom: 0 }),
            zIndex: 15,
            overflow: "hidden",
        }
    }

    let vRulerStyle: React.CSSProperties | null = null
    if (showV) {
        vRulerStyle = {
            position: "absolute",
            top: canvasTop,
            bottom: canvasBottom,
            height: canvasH,
            width: T,
            ...(vPos === "left" ? { left: 0 } : { right: 0 }),
            zIndex: 15,
            overflow: "hidden",
        }
    }

    let cornerStyle: React.CSSProperties | null = null
    if (showH && showV) {
        cornerStyle = {
            position: "absolute",
            width: T,
            height: T,
            zIndex: 20,
            ...(hPos === "top" ? { top: 0 } : { bottom: 0 }),
            ...(vPos === "left" ? { left: 0 } : { right: 0 }),
        }
    }

    return {
        canvasTop,
        canvasLeft,
        canvasRight,
        canvasBottom,
        hRulerStyle,
        vRulerStyle,
        cornerStyle,
    }
}

// ─── Ruler drawing (canvas) ───────────────────────────────────────────────────

function drawRuler(
    ctx: CanvasRenderingContext2D,
    axis: Axis,
    length: number,
    thickness: number,
    dpr: number,
    theme: RulerTheme
) {
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
    ctx.fillStyle = theme.bg
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)

    ctx.strokeStyle = theme.border
    ctx.lineWidth = dpr
    if (axis === "horizontal") {
        ctx.beginPath()
        ctx.moveTo(0, thickness * dpr)
        ctx.lineTo(length * dpr, thickness * dpr)
        ctx.stroke()
    } else {
        ctx.beginPath()
        ctx.moveTo(thickness * dpr, 0)
        ctx.lineTo(thickness * dpr, length * dpr)
        ctx.stroke()
    }

    const interval = 36
    const minorCount = 6
    ctx.fillStyle = theme.tickColor
    ctx.strokeStyle = theme.tickColor
    ctx.lineWidth = dpr
    ctx.font = FONT

    for (let pos = 0; pos < length; pos += interval) {
        const screenPos = pos * dpr
        const majorLen = thickness * 0.55 * dpr
        const minorLen = thickness * 0.3 * dpr
        const microLen = thickness * 0.2 * dpr

        for (let m = 1; m < minorCount; m++) {
            const mPos = screenPos + (m / minorCount) * interval * dpr
            const tLen = m === minorCount / 2 ? minorLen : microLen
            ctx.beginPath()
            if (axis === "horizontal") {
                ctx.moveTo(mPos, thickness * dpr)
                ctx.lineTo(mPos, thickness * dpr - tLen)
            } else {
                ctx.moveTo(thickness * dpr, mPos)
                ctx.lineTo(thickness * dpr - tLen, mPos)
            }
            ctx.stroke()
        }

        ctx.beginPath()
        if (axis === "horizontal") {
            ctx.moveTo(screenPos, thickness * dpr)
            ctx.lineTo(screenPos, thickness * dpr - majorLen)
        } else {
            ctx.moveTo(thickness * dpr, screenPos)
            ctx.lineTo(thickness * dpr - majorLen, screenPos)
        }
        ctx.stroke()

        if (pos > 0) {
            ctx.save()
            ctx.fillStyle = theme.labelColor
            ctx.font = FONT
            if (axis === "horizontal") {
                ctx.fillText(
                    String(pos),
                    screenPos + 2 * dpr,
                    (thickness - 5) * dpr
                )
            } else {
                ctx.translate((thickness - 5) * dpr, screenPos - 2 * dpr)
                ctx.rotate(-Math.PI / 2)
                ctx.fillText(String(pos), 0, 0)
            }
            ctx.restore()
        }
    }
}

// ─── RulerCanvas ─────────────────────────────────────────────────────────────

interface RulerCanvasProps {
    axis: Axis
    length: number
    thickness: number
    cursorPos: number | null
    theme: RulerTheme
    onDragStart: (startPos: number) => void
}

function RulerCanvas({
    axis,
    length,
    thickness,
    cursorPos,
    theme,
    onDragStart,
}: RulerCanvasProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1

    useLayoutEffect(() => {
        const canvas = canvasRef.current
        if (!canvas) return
        const ctx = canvas.getContext("2d")
        if (!ctx) return
        drawRuler(ctx, axis, length, thickness, dpr, theme)
    }, [axis, length, thickness, dpr, theme])

    useLayoutEffect(() => {
        const canvas = canvasRef.current
        if (!canvas) return
        const ctx = canvas.getContext("2d")
        if (!ctx) return
        drawRuler(ctx, axis, length, thickness, dpr, theme)
        if (cursorPos !== null) {
            ctx.save()
            ctx.strokeStyle = CURSOR_LINE_COLOR
            ctx.lineWidth = dpr
            ctx.beginPath()
            if (axis === "horizontal") {
                ctx.moveTo(cursorPos * dpr, 0)
                ctx.lineTo(cursorPos * dpr, thickness * dpr)
            } else {
                ctx.moveTo(0, cursorPos * dpr)
                ctx.lineTo(thickness * dpr, cursorPos * dpr)
            }
            ctx.stroke()
            ctx.restore()
        }
    }, [axis, length, thickness, cursorPos, dpr, theme])

    const handleMouseDown = useCallback(
        (e: React.MouseEvent<HTMLCanvasElement>) => {
            e.preventDefault()
            const rect = (e.target as HTMLCanvasElement).getBoundingClientRect()
            const pos =
                axis === "horizontal"
                    ? e.clientX - rect.left
                    : e.clientY - rect.top
            onDragStart(pos)
        },
        [axis, onDragStart]
    )

    const w = axis === "horizontal" ? length : thickness
    const h = axis === "horizontal" ? thickness : length

    return (
        <canvas
            ref={canvasRef}
            width={w * dpr}
            height={h * dpr}
            style={{
                width: w,
                height: h,
                cursor: DEFAULT_CURSOR,
                display: "block",
                flexShrink: 0,
            }}
            onMouseDown={handleMouseDown}
        />
    )
}

// ─── GuideLabel ──────────────────────────────────────────────────────────────

interface GuideLabelProps {
    axis: Axis
    cursorAlongAxis: number
    cursorPerp: number
    canvasWidth: number
    canvasHeight: number
}

function GuideLabel({
    axis,
    cursorAlongAxis,
    canvasWidth,
    canvasHeight,
}: GuideLabelProps) {
    const isH = axis === "horizontal"
    const APPROX_LABEL_WIDTH = 28
    const APPROX_LABEL_HEIGHT = 9
    const ABOVE = 10
    const B = GUIDE_HIT_BUFFER

    const sharedStyle: React.CSSProperties = {
        position: "absolute",
        pointerEvents: "none",
        zIndex: 200,
        fontFamily: '"SF Mono", "Menlo", "Consolas", monospace',
        fontSize: 9,
        fontWeight: 500,
        color: GUIDE_LABEL_COLOR,
        whiteSpace: "nowrap",
        lineHeight: 1,
        letterSpacing: "0.03em",
    }

    if (isH) {
        const clampedX = Math.max(
            APPROX_LABEL_WIDTH / 2,
            Math.min(cursorAlongAxis, canvasWidth - APPROX_LABEL_WIDTH / 2)
        )
        const labelTop = B - ABOVE - APPROX_LABEL_HEIGHT
        return (
            <div
                style={{
                    ...sharedStyle,
                    left: clampedX,
                    top: labelTop,
                    transform: "translateX(-50%)",
                }}
            >
                guide
            </div>
        )
    } else {
        const clampedY = Math.max(
            0,
            Math.min(cursorAlongAxis, canvasHeight - APPROX_LABEL_HEIGHT)
        )
        return (
            <div
                style={{
                    ...sharedStyle,
                    left: B + 4,
                    top: clampedY - ABOVE - APPROX_LABEL_HEIGHT,
                }}
            >
                guide
            </div>
        )
    }
}

// ─── GuideMarker ─────────────────────────────────────────────────────────────

interface GuideMarkerProps {
    axis: Axis
    cursorAlongAxis: number
    canvasWidth: number
    canvasHeight: number
}

function GuideMarker({
    axis,
    cursorAlongAxis,
    canvasWidth,
    canvasHeight,
}: GuideMarkerProps) {
    const isH = axis === "horizontal"
    const half = MARKER_SIZE / 2
    const B = GUIDE_HIT_BUFFER
    const clamped = isH
        ? Math.max(half, Math.min(cursorAlongAxis, canvasWidth - half))
        : Math.max(half, Math.min(cursorAlongAxis, canvasHeight - half))

    const style: React.CSSProperties = isH
        ? {
              position: "absolute",
              left: clamped - half,
              top: B - half,
              width: MARKER_SIZE,
              height: MARKER_SIZE,
              pointerEvents: "none",
              zIndex: 201,
              imageRendering: "pixelated",
          }
        : {
              position: "absolute",
              top: clamped - half,
              left: B - half,
              width: MARKER_SIZE,
              height: MARKER_SIZE,
              pointerEvents: "none",
              zIndex: 201,
              imageRendering: "pixelated",
          }

    return <img src={MARKER_DATA_URI} alt="" style={style} draggable={false} />
}

// ─── PendingGuideLine ─────────────────────────────────────────────────────────

interface PendingGuideLineProps {
    pending: PendingGuide
    canvasWidth: number
    canvasHeight: number
    cursor: { x: number; y: number } | null
}

function PendingGuideLine({
    pending,
    canvasWidth,
    canvasHeight,
    cursor,
}: PendingGuideLineProps) {
    const isH = pending.axis === "horizontal"
    const lineStyle: React.CSSProperties = isH
        ? {
              position: "absolute",
              left: 0,
              top: pending.position,
              width: canvasWidth,
              height: 1,
              background: GUIDE_COLOR,
              pointerEvents: "none",
              zIndex: 90,
              overflow: "visible",
          }
        : {
              position: "absolute",
              top: 0,
              left: pending.position,
              width: 1,
              height: canvasHeight,
              background: GUIDE_COLOR,
              pointerEvents: "none",
              zIndex: 90,
              overflow: "visible",
          }

    const cursorAlongAxis = cursor === null ? 0 : isH ? cursor.x : cursor.y
    const cursorPerp =
        cursor === null ? 0 : isH ? cursor.y - pending.position : 0

    return (
        <div style={lineStyle}>
            {cursor !== null && (
                <GuideLabel
                    axis={pending.axis}
                    cursorAlongAxis={cursorAlongAxis}
                    cursorPerp={cursorPerp}
                    canvasWidth={canvasWidth}
                    canvasHeight={canvasHeight}
                />
            )}
        </div>
    )
}

// ─── DragDeltaTooltip ────────────────────────────────────────────────────────

interface DragDeltaTooltipProps {
    posX: number
    posY: number
    axis: Axis
    cursor: { x: number; y: number }
    canvasWidth: number
    canvasHeight: number
}

function DragDeltaTooltip({
    posX,
    posY,
    cursor,
    canvasWidth,
    canvasHeight,
}: DragDeltaTooltipProps) {
    const OFFSET_X = 16
    const OFFSET_Y = 8
    const TOOLTIP_W = 84
    const TOOLTIP_H = 36

    const left = Math.min(cursor.x + OFFSET_X, canvasWidth - TOOLTIP_W - 4)
    const top = Math.min(cursor.y + OFFSET_Y, canvasHeight - TOOLTIP_H - 4)

    const containerStyle: React.CSSProperties = {
        position: "absolute",
        left,
        top,
        background: "rgba(30,30,30,0.92)",
        borderRadius: 4,
        padding: "5px 8px",
        pointerEvents: "none",
        zIndex: 300,
        display: "flex",
        flexDirection: "column",
        gap: 2,
        backdropFilter: "blur(2px)",
        border: "1px solid rgba(255,255,255,0.08)",
    }

    const rowStyle: React.CSSProperties = {
        fontFamily: '"SF Mono", "Menlo", "Consolas", monospace',
        fontSize: 10,
        lineHeight: 1,
        color: "#e0e0e0",
        whiteSpace: "nowrap",
    }

    return (
        <div style={containerStyle}>
            <span style={rowStyle}>dX: {posX} px</span>
            <span style={rowStyle}>dY: {posY} px</span>
        </div>
    )
}

// ─── GuideLine ───────────────────────────────────────────────────────────────

interface GuideLineProps {
    guide: Guide
    canvasWidth: number
    canvasHeight: number
    cursorInCanvas: { x: number; y: number } | null
    onDragStart: (id: number, canvasRelativeMousePos: number) => void
    onRemove: (id: number) => void
}

function GuideLine({
    guide,
    canvasWidth,
    canvasHeight,
    cursorInCanvas,
    onDragStart,
    onRemove,
}: GuideLineProps) {
    const [hovered, setHovered] = useState(false)
    const isH = guide.axis === "horizontal"
    const B = GUIDE_HIT_BUFFER
    const color = hovered ? GUIDE_HOVER_COLOR : GUIDE_COLOR

    const hitStyle: React.CSSProperties = isH
        ? {
              position: "absolute",
              left: 0,
              top: guide.position - B,
              width: canvasWidth,
              height: 1 + B * 2,
              cursor: hovered ? GUIDE_HOVER_CURSOR : DEFAULT_CURSOR,
              pointerEvents: "auto",
              zIndex: 100,
              overflow: "visible",
          }
        : {
              position: "absolute",
              top: 0,
              left: guide.position - B,
              width: 1 + B * 2,
              height: canvasHeight,
              cursor: hovered ? GUIDE_HOVER_CURSOR : DEFAULT_CURSOR,
              pointerEvents: "auto",
              zIndex: 100,
              overflow: "visible",
          }

    const lineStyle: React.CSSProperties = isH
        ? {
              position: "absolute",
              left: 0,
              top: B,
              width: "100%",
              height: 1,
              background: color,
              pointerEvents: "none",
          }
        : {
              position: "absolute",
              top: 0,
              left: B,
              width: 1,
              height: "100%",
              background: color,
              pointerEvents: "none",
          }

    const cursorAlongAxis =
        cursorInCanvas === null ? 0 : isH ? cursorInCanvas.x : cursorInCanvas.y
    const cursorPerp =
        cursorInCanvas === null
            ? 0
            : isH
              ? cursorInCanvas.y - (guide.position - B)
              : 0

    return (
        <div
            style={hitStyle}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onMouseDown={(e) => {
                if (e.button !== 0) return
                e.preventDefault()
                e.stopPropagation()
                const canvasPos = isH
                    ? (cursorInCanvas?.y ?? guide.position)
                    : (cursorInCanvas?.x ?? guide.position)
                onDragStart(guide.id, canvasPos)
            }}
            onContextMenu={(e) => {
                e.preventDefault()
                e.stopPropagation()
                onRemove(guide.id)
            }}
            title="Drag to move · Hold Option/Ctrl while dragging to duplicate · Right-click to remove"
        >
            <div style={lineStyle} />
            {hovered && cursorInCanvas !== null && (
                <>
                    <GuideMarker
                        axis={guide.axis}
                        cursorAlongAxis={cursorAlongAxis}
                        canvasWidth={canvasWidth}
                        canvasHeight={canvasHeight}
                    />
                    <GuideLabel
                        axis={guide.axis}
                        cursorAlongAxis={cursorAlongAxis}
                        cursorPerp={cursorPerp}
                        canvasWidth={canvasWidth}
                        canvasHeight={canvasHeight}
                    />
                </>
            )}
        </div>
    )
}

// ─── Main component ───────────────────────────────────────────────────────────

export interface RulerProps {
    /** Whether placed guides are rendered. Defaults to true. */
    showGuides?: boolean
    /** Use the light theme instead of dark. Defaults to false. */
    lightMode?: boolean
    /** Show the horizontal ruler strip. Defaults to true. */
    showHorizontalRuler?: boolean
    /** Which edge the horizontal ruler sits on. Defaults to "top". */
    horizontalPosition?: "top" | "bottom"
    /** Show the vertical ruler strip. Defaults to true. */
    showVerticalRuler?: boolean
    /** Which edge the vertical ruler sits on. Defaults to "left". */
    verticalPosition?: "left" | "right"
}

export function Ruler({
    showGuides = true,
    lightMode = false,
    showHorizontalRuler = true,
    horizontalPosition = "top",
    showVerticalRuler = true,
    verticalPosition = "left",
}: RulerProps) {
    const theme = lightMode ? LIGHT_THEME : DARK_THEME

    const containerRef = useRef<HTMLDivElement>(null)
    const [size, setSize] = useState({ width: 0, height: 0 })

    useEffect(() => {
        const el = containerRef.current
        if (!el) return
        const obs = new ResizeObserver((entries) => {
            for (const entry of entries) {
                const { width, height } = entry.contentRect
                setSize({ width, height })
            }
        })
        obs.observe(el)
        return () => obs.disconnect()
    }, [])

    const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null)
    const [guides, setGuides] = useState<Guide[]>([])
    const [pendingGuide, setPendingGuide] = useState<PendingGuide | null>(null)

    const nextId = useRef(1)
    const draggingGuide = useRef<{
        id: number
        axis: Axis
        offset: number
        isDuplicating: boolean
        originalPosition: number
    } | null>(null)
    const pendingGuideRef = useRef<PendingGuide | null>(null)

    const [dragDelta, setDragDelta] = useState<{
        axis: Axis
        x: number
        y: number
    } | null>(null)

    const T = RULER_THICKNESS
    const layout = computeLayout(
        size.width,
        size.height,
        showHorizontalRuler,
        horizontalPosition,
        showVerticalRuler,
        verticalPosition
    )

    const canvasW = size.width - layout.canvasLeft - layout.canvasRight
    const canvasH = size.height - layout.canvasTop - layout.canvasBottom

    const overlayRef = useRef<HTMLDivElement>(null)
    const canvasWRef = useRef(canvasW)
    const canvasHRef = useRef(canvasH)
    useEffect(() => {
        canvasWRef.current = canvasW
    }, [canvasW])
    useEffect(() => {
        canvasHRef.current = canvasH
    }, [canvasH])

    useEffect(() => {
        const onMove = (e: MouseEvent) => {
            const overlay = overlayRef.current
            if (!overlay) return
            const rect = overlay.getBoundingClientRect()
            const x = e.clientX - rect.left
            const y = e.clientY - rect.top

            const inside =
                x >= 0 && x <= rect.width && y >= 0 && y <= rect.height
            setCursor(inside ? { x, y } : null)

            if (pendingGuideRef.current) {
                const pos =
                    pendingGuideRef.current.axis === "horizontal" ? y : x
                const updated = { ...pendingGuideRef.current, position: pos }
                pendingGuideRef.current = updated
                setPendingGuide(updated)
            }

            if (draggingGuide.current) {
                const drag = draggingGuide.current
                const modDown = e.altKey || e.ctrlKey
                const cW = canvasWRef.current
                const cH = canvasHRef.current

                if (modDown && !drag.isDuplicating) {
                    drag.isDuplicating = true
                    setGuides((prev) =>
                        prev.map((g) =>
                            g.id === drag.id
                                ? { ...g, position: drag.originalPosition }
                                : g
                        )
                    )
                    const currentPos = drag.axis === "horizontal" ? y : x
                    const newPending: PendingGuide = {
                        axis: drag.axis,
                        position: currentPos,
                    }
                    pendingGuideRef.current = newPending
                    setPendingGuide(newPending)
                } else if (!modDown && drag.isDuplicating) {
                    drag.isDuplicating = false
                    pendingGuideRef.current = null
                    setPendingGuide(null)
                    setGuides((prev) =>
                        prev.map((g) => {
                            if (g.id !== drag.id) return g
                            const mousePosOnAxis =
                                g.axis === "horizontal" ? y : x
                            const pos = Math.max(
                                0,
                                Math.min(
                                    mousePosOnAxis - drag.offset,
                                    g.axis === "horizontal" ? cH : cW
                                )
                            )
                            return { ...g, position: pos }
                        })
                    )
                } else if (drag.isDuplicating) {
                    if (pendingGuideRef.current) {
                        const pos =
                            pendingGuideRef.current.axis === "horizontal"
                                ? y
                                : x
                        const updated = {
                            ...pendingGuideRef.current,
                            position: pos,
                        }
                        pendingGuideRef.current = updated
                        setPendingGuide(updated)
                    }
                } else {
                    setGuides((prev) =>
                        prev.map((g) => {
                            if (g.id !== drag.id) return g
                            const mousePosOnAxis =
                                g.axis === "horizontal" ? y : x
                            const pos = Math.max(
                                0,
                                Math.min(
                                    mousePosOnAxis - drag.offset,
                                    g.axis === "horizontal" ? cH : cW
                                )
                            )
                            setDragDelta({
                                axis: g.axis,
                                x: Math.round(g.axis === "vertical" ? pos : x),
                                y: Math.round(
                                    g.axis === "horizontal" ? pos : y
                                ),
                            })
                            return { ...g, position: pos }
                        })
                    )
                }
            }
        }

        const onUp = (e: MouseEvent) => {
            if (pendingGuideRef.current) {
                const overlay = overlayRef.current
                if (overlay) {
                    const rect = overlay.getBoundingClientRect()
                    const axis = pendingGuideRef.current.axis
                    const raw =
                        axis === "horizontal"
                            ? e.clientY - rect.top
                            : e.clientX - rect.left
                    const limit =
                        axis === "horizontal"
                            ? canvasHRef.current
                            : canvasWRef.current
                    if (raw > 0 && raw < limit) {
                        setGuides((prev) => [
                            ...prev,
                            { id: nextId.current++, axis, position: raw },
                        ])
                    }
                }
                pendingGuideRef.current = null
                setPendingGuide(null)
            }
            draggingGuide.current = null
            setDragDelta(null)
        }

        const cancel = () => {
            if (draggingGuide.current) {
                draggingGuide.current = null
                setDragDelta(null)
            }
        }

        window.addEventListener("mousemove", onMove)
        window.addEventListener("mouseup", onUp)
        document.addEventListener("mouseleave", cancel)
        document.addEventListener("visibilitychange", cancel)
        return () => {
            window.removeEventListener("mousemove", onMove)
            window.removeEventListener("mouseup", onUp)
            document.removeEventListener("mouseleave", cancel)
            document.removeEventListener("visibilitychange", cancel)
        }
    }, [])

    const startHGuide = useCallback(() => {
        const initial: PendingGuide = { axis: "horizontal", position: 0 }
        pendingGuideRef.current = initial
        setPendingGuide(initial)
    }, [])

    const startVGuide = useCallback(() => {
        const initial: PendingGuide = { axis: "vertical", position: 0 }
        pendingGuideRef.current = initial
        setPendingGuide(initial)
    }, [])

    const handleGuideDragStart = useCallback(
        (id: number, canvasRelativeMousePos: number) => {
            const guide = guides.find((g) => g.id === id)
            if (!guide) return
            draggingGuide.current = {
                id,
                axis: guide.axis,
                offset: canvasRelativeMousePos - guide.position,
                isDuplicating: false,
                originalPosition: guide.position,
            }
        },
        [guides]
    )

    const handleGuideRemove = useCallback((id: number) => {
        setGuides((prev) => prev.filter((g) => g.id !== id))
    }, [])

    if (size.width === 0) {
        return (
            <div
                ref={containerRef}
                style={{ width: "100%", height: "100%", position: "relative" }}
            />
        )
    }

    return (
        <div
            ref={containerRef}
            style={{
                width: "100%",
                height: "100%",
                position: "relative",
                overflow: "hidden",
                userSelect: "none",
                pointerEvents: "none",
            }}
        >
            {layout.cornerStyle && (
                <div
                    style={{
                        ...layout.cornerStyle,
                        background: theme.cornerBg,
                        borderRight:
                            verticalPosition === "left"
                                ? `1px solid ${theme.border}`
                                : undefined,
                        borderLeft:
                            verticalPosition === "right"
                                ? `1px solid ${theme.border}`
                                : undefined,
                        borderBottom:
                            horizontalPosition === "top"
                                ? `1px solid ${theme.border}`
                                : undefined,
                        borderTop:
                            horizontalPosition === "bottom"
                                ? `1px solid ${theme.border}`
                                : undefined,
                        pointerEvents: "none",
                    }}
                />
            )}

            {layout.hRulerStyle && (
                <div
                    style={{
                        ...layout.hRulerStyle,
                        pointerEvents: "auto",
                        cursor: DEFAULT_CURSOR,
                    }}
                >
                    <RulerCanvas
                        axis="horizontal"
                        length={canvasW}
                        thickness={T}
                        cursorPos={cursor?.x ?? null}
                        theme={theme}
                        onDragStart={startHGuide}
                    />
                </div>
            )}

            {layout.vRulerStyle && (
                <div
                    style={{
                        ...layout.vRulerStyle,
                        pointerEvents: "auto",
                        cursor: DEFAULT_CURSOR,
                    }}
                >
                    <RulerCanvas
                        axis="vertical"
                        length={canvasH}
                        thickness={T}
                        cursorPos={cursor?.y ?? null}
                        theme={theme}
                        onDragStart={startVGuide}
                    />
                </div>
            )}

            <div
                ref={overlayRef}
                style={{
                    position: "absolute",
                    top: layout.canvasTop,
                    left: layout.canvasLeft,
                    width: canvasW,
                    height: canvasH,
                    zIndex: 5,
                    overflow: "visible",
                    pointerEvents: "none",
                }}
            >
                {pendingGuide !== null && (
                    <PendingGuideLine
                        pending={pendingGuide}
                        canvasWidth={canvasW}
                        canvasHeight={canvasH}
                        cursor={cursor}
                    />
                )}

                {showGuides &&
                    guides.map((guide) => (
                        <GuideLine
                            key={guide.id}
                            guide={guide}
                            canvasWidth={canvasW}
                            canvasHeight={canvasH}
                            cursorInCanvas={cursor}
                            onDragStart={handleGuideDragStart}
                            onRemove={handleGuideRemove}
                        />
                    ))}

                {dragDelta !== null && cursor !== null && (
                    <DragDeltaTooltip
                        posX={dragDelta.x}
                        posY={dragDelta.y}
                        axis={dragDelta.axis}
                        cursor={cursor}
                        canvasWidth={canvasW}
                        canvasHeight={canvasH}
                    />
                )}
            </div>
        </div>
    )
}

export default Ruler
