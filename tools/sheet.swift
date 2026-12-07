// sheet <out.jpg> <cols> <label=path>...
import AppKit
let a = CommandLine.arguments
let cols = Int(a[2])!, items = a.dropFirst(3).map { $0.split(separator: "=", maxSplits: 1).map(String.init) }
let cell = 220.0, lab = 22.0
let rows = (items.count + cols - 1) / cols
let W = Double(cols) * cell, H = Double(rows) * (cell + lab)
let img = NSImage(size: NSSize(width: W, height: H))
img.lockFocus()
NSColor(white: 0.85, alpha: 1).setFill(); NSRect(x: 0, y: 0, width: W, height: H).fill()
for (i, it) in items.enumerated() {
  let c = Double(i % cols), r = Double(i / cols)
  let y = H - (r + 1) * (cell + lab)
  let box = NSRect(x: c * cell + 4, y: y + lab, width: cell - 8, height: cell - 8)
  NSColor.white.setFill(); box.fill()
  if let im = NSImage(contentsOfFile: it[1]) {
    let s = min(box.width / im.size.width, box.height / im.size.height)
    let w = im.size.width * s, h = im.size.height * s
    im.draw(in: NSRect(x: box.midX - w/2, y: box.midY - h/2, width: w, height: h))
  }
  (it[0] as NSString).draw(at: NSPoint(x: c * cell + 6, y: y + 3), withAttributes: [.font: NSFont.boldSystemFont(ofSize: 15)])
}
img.unlockFocus()
let rep = NSBitmapImageRep(data: img.tiffRepresentation!)!
try! rep.representation(using: .jpeg, properties: [.compressionFactor: 0.8])!.write(to: URL(fileURLWithPath: a[1]))
