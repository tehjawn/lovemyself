import AppKit
import CoreGraphics
import Foundation

func renderIcon(size: Int, roundedMask: Bool) -> NSBitmapImageRep {
    let s = CGFloat(size)
    let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil,
        pixelsWide: size,
        pixelsHigh: size,
        bitsPerSample: 8,
        samplesPerPixel: 4,
        hasAlpha: true,
        isPlanar: false,
        colorSpaceName: .deviceRGB,
        bytesPerRow: 0,
        bitsPerPixel: 0
    )!

    NSGraphicsContext.saveGraphicsState()
    let ctx = NSGraphicsContext(bitmapImageRep: rep)!.cgContext
    ctx.setAllowsAntialiasing(true)
    ctx.setShouldAntialias(true)

    let rect = CGRect(x: 0, y: 0, width: s, height: s)

    if roundedMask {
        let inset = s * 0.08
        let box = rect.insetBy(dx: inset, dy: inset)
        let corner = box.width * 0.225
        let path = CGPath(roundedRect: box, cornerWidth: corner, cornerHeight: corner, transform: nil)
        ctx.addPath(path)
        ctx.clip()
    }

    // Warm Cozy Umber radial gradient background
    let colorSpace = CGColorSpaceCreateDeviceRGB()
    let bgColors = [
        CGColor(red: 0.165, green: 0.149, blue: 0.133, alpha: 1.0), // #2a2622
        CGColor(red: 0.094, green: 0.086, blue: 0.078, alpha: 1.0), // #181614
    ] as CFArray
    let bgGrad = CGGradient(colorsSpace: colorSpace, colors: bgColors, locations: [0.0, 1.0])!
    ctx.drawRadialGradient(
        bgGrad,
        startCenter: CGPoint(x: s * 0.42, y: s * 0.62),
        startRadius: 0,
        endCenter: CGPoint(x: s * 0.5, y: s * 0.5),
        endRadius: s * 0.68,
        options: [.drawsAfterEndLocation]
    )

    // Soft warm oat & sage ambient aura
    let auraColors = [
        CGColor(red: 0.60, green: 0.655, blue: 0.553, alpha: 0.28), // #99a78d
        CGColor(red: 0.60, green: 0.655, blue: 0.553, alpha: 0.0),
    ] as CFArray
    let auraGrad = CGGradient(colorsSpace: colorSpace, colors: auraColors, locations: [0.0, 1.0])!
    ctx.drawRadialGradient(
        auraGrad,
        startCenter: CGPoint(x: s * 0.5, y: s * 0.5),
        startRadius: s * 0.05,
        endCenter: CGPoint(x: s * 0.5, y: s * 0.5),
        endRadius: s * 0.36,
        options: []
    )

    // Outer subtle warm-linen mirror ring
    let center = CGPoint(x: s * 0.5, y: s * 0.5)
    let outerRadius = s * 0.255
    ctx.setStrokeColor(CGColor(red: 0.894, green: 0.867, blue: 0.824, alpha: 0.22))
    ctx.setLineWidth(s * 0.018)
    ctx.addArc(center: center, radius: outerRadius, startAngle: 0, endAngle: .pi * 2, clockwise: false)
    ctx.strokePath()

    // Sage progress arc (echoes the Scorecard serenity ring)
    ctx.setStrokeColor(CGColor(red: 0.60, green: 0.655, blue: 0.553, alpha: 0.92))
    ctx.setLineWidth(s * 0.022)
    ctx.setLineCap(.round)
    ctx.addArc(
        center: center,
        radius: outerRadius,
        startAngle: .pi * 0.15,
        endAngle: .pi * 1.68,
        clockwise: false
    )
    ctx.strokePath()

    // Soft porcelain inner mirror orb
    let orbRadius = s * 0.115
    let orbColors = [
        CGColor(red: 0.96, green: 0.935, blue: 0.895, alpha: 0.98), // warm linen
        CGColor(red: 0.84, green: 0.785, blue: 0.715, alpha: 0.95), // warm oat sand
    ] as CFArray
    let orbGrad = CGGradient(colorsSpace: colorSpace, colors: orbColors, locations: [0.0, 1.0])!
    ctx.saveGState()
    ctx.addArc(center: center, radius: orbRadius, startAngle: 0, endAngle: .pi * 2, clockwise: false)
    ctx.clip()
    ctx.drawRadialGradient(
        orbGrad,
        startCenter: CGPoint(x: center.x - orbRadius * 0.28, y: center.y + orbRadius * 0.28),
        startRadius: 0,
        endCenter: center,
        endRadius: orbRadius * 1.1,
        options: [.drawsAfterEndLocation]
    )
    ctx.restoreGState()

    // Hairline border on macOS squircle
    if roundedMask {
        let inset = s * 0.08
        let box = rect.insetBy(dx: inset, dy: inset)
        let corner = box.width * 0.225
        let path = CGPath(roundedRect: box, cornerWidth: corner, cornerHeight: corner, transform: nil)
        ctx.addPath(path)
        ctx.setStrokeColor(CGColor(red: 0.92, green: 0.89, blue: 0.84, alpha: 0.14))
        ctx.setLineWidth(s * 0.008)
        ctx.strokePath()
    }

    NSGraphicsContext.restoreGraphicsState()
    return rep
}

func savePNG(_ rep: NSBitmapImageRep, to path: String) {
    let data = rep.representation(using: .png, properties: [:])!
    try! data.write(to: URL(fileURLWithPath: path))
}

let fm = FileManager.default
try! fm.createDirectory(atPath: "public/icons", withIntermediateDirectories: true)
try! fm.createDirectory(atPath: "macos/LoveMyself.iconset", withIntermediateDirectories: true)

// PWA icons (full-bleed square; OS applies its own mask)
savePNG(renderIcon(size: 180, roundedMask: false), to: "public/icons/apple-touch-icon.png")
savePNG(renderIcon(size: 192, roundedMask: false), to: "public/icons/icon-192.png")
savePNG(renderIcon(size: 512, roundedMask: false), to: "public/icons/icon-512.png")

// macOS .iconset sizes (squircle with macOS padding)
let macSizes: [(String, Int)] = [
    ("icon_16x16.png", 16),
    ("icon_16x16@2x.png", 32),
    ("icon_32x32.png", 32),
    ("icon_32x32@2x.png", 64),
    ("icon_128x128.png", 128),
    ("icon_128x128@2x.png", 256),
    ("icon_256x256.png", 256),
    ("icon_256x256@2x.png", 512),
    ("icon_512x512.png", 512),
    ("icon_512x512@2x.png", 1024),
]

for (name, px) in macSizes {
    savePNG(renderIcon(size: px, roundedMask: true), to: "macos/LoveMyself.iconset/\(name)")
}

print("Generated PWA icons and macOS iconset.")
