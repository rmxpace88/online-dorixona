// Foydalanish: removebg <kirish> <chiqish.jpg> [o'lcham]
// Rasm fonini Vision yordamida olib tashlaydi, obyektni oq fonga markazda joylaydi.
import Foundation
import Vision
import CoreImage
import AppKit

let args = CommandLine.arguments
guard args.count >= 3, let input = CIImage(contentsOf: URL(fileURLWithPath: args[1])) else {
    FileHandle.standardError.write("rasm o'qilmadi\n".data(using: .utf8)!); exit(1)
}
let size = CGFloat(args.count > 3 ? Double(args[3])! : 800)
let ctx = CIContext()
var subject = input
var extent = input.extent
var cut = false

let req = VNGenerateForegroundInstanceMaskRequest()
let handler = VNImageRequestHandler(ciImage: input)
do {
    try handler.perform([req])
    if let obs = req.results?.first, !obs.allInstances.isEmpty {
        let mask = try obs.generateScaledMaskForImage(forInstances: obs.allInstances, from: handler)
        let maskImg = CIImage(cvPixelBuffer: mask)
        let clear = CIImage(color: .clear).cropped(to: input.extent)
        subject = input.applyingFilter("CIBlendWithMask", parameters: [
            kCIInputBackgroundImageKey: clear, kCIInputMaskImageKey: maskImg])
        // Maska chegaralari (bounding box)
        if let cg = ctx.createCGImage(maskImg, from: maskImg.extent) {
            let w = cg.width, h = cg.height
            var data = [UInt8](repeating: 0, count: w * h)
            let gctx = CGContext(data: &data, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w,
                                 space: CGColorSpaceCreateDeviceGray(), bitmapInfo: 0)!
            gctx.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
            var minX = w, minY = h, maxX = 0, maxY = 0
            for y in 0..<h { for x in 0..<w where data[y * w + x] > 40 {
                minX = min(minX, x); maxX = max(maxX, x); minY = min(minY, y); maxY = max(maxY, y) } }
            if maxX > minX && maxY > minY {
                // CGContext qatorlari yuqoridan boshlanadi, CIImage esa pastdan
                extent = CGRect(x: CGFloat(minX), y: CGFloat(h - 1 - maxY),
                                width: CGFloat(maxX - minX + 1), height: CGFloat(maxY - minY + 1))
                cut = true
            }
        }
    }
} catch {
    FileHandle.standardError.write("vision xato: \(error)\n".data(using: .utf8)!)
}

// Oq kvadrat kanvasga joylash (8% chekka)
let pad = size * 0.08
let scale = min((size - 2 * pad) / extent.width, (size - 2 * pad) / extent.height)
let placed = subject.cropped(to: extent)
    .transformed(by: CGAffineTransform(translationX: -extent.minX, y: -extent.minY))
    .transformed(by: CGAffineTransform(scaleX: scale, y: scale))
let dx = (size - extent.width * scale) / 2, dy = (size - extent.height * scale) / 2
let moved = placed.transformed(by: CGAffineTransform(translationX: dx, y: dy))
let white = CIImage(color: .white).cropped(to: CGRect(x: 0, y: 0, width: size, height: size))
let out = moved.composited(over: white)

let cs = CGColorSpace(name: CGColorSpace.sRGB)!
try! ctx.writeJPEGRepresentation(of: out, to: URL(fileURLWithPath: args[2]), colorSpace: cs,
    options: [kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption: 0.86])
print(cut ? "ok" : "fon topilmadi (asl rasm)")
