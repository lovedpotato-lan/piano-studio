import AppKit
import PDFKit
let args = CommandLine.arguments
guard args.count == 4, let pdf = PDFDocument(url: URL(fileURLWithPath:args[1])) else {fatalError("PDF 无法打开")}
let xml = try Data(contentsOf: URL(fileURLWithPath:args[2]))
var pages = [String]()
for i in 0..<pdf.pageCount {
    guard let page = pdf.page(at:i) else {continue}
    let image = page.thumbnail(of:NSSize(width:1500,height:1900),for:.mediaBox)
    guard let tiff = image.tiffRepresentation,let raster = NSBitmapImageRep(data:tiff),
          let data = raster.representation(using:.jpeg,properties:[.compressionFactor:0.88]) else {continue}
    pages.append("data:image/jpeg;base64," + data.base64EncodedString())
}
let title = URL(fileURLWithPath:args[1]).deletingPathExtension().lastPathComponent
let package:[String:Any] = ["mxl":xml.base64EncodedString(),"pages":pages,"title":title]
let data = try JSONSerialization.data(withJSONObject:package,options:[.withoutEscapingSlashes])
try data.write(to:URL(fileURLWithPath:args[3]),options:.atomic)
print("原谱共 \(pages.count) 页，练习包已生成。")
