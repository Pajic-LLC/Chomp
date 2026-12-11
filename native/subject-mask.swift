import Foundation
import Vision
import CoreImage
import ImageIO
import UniformTypeIdentifiers

// Process only the local, bounded image passed by the editor; no network.
func run() throws {
    guard CommandLine.arguments.count == 3 else { throw NSError(domain:"ChompSubject",code:1) }
    let input = URL(fileURLWithPath: CommandLine.arguments[1])
    let output = URL(fileURLWithPath: CommandLine.arguments[2])
    let handler = VNImageRequestHandler(url: input, options: [:])
    let request = VNGenerateForegroundInstanceMaskRequest()
    try handler.perform([request])
    guard let observation = request.results?.first, !observation.allInstances.isEmpty else {
        throw NSError(domain:"ChompSubject",code:2,userInfo:[NSLocalizedDescriptionKey:"No foreground subject detected."])
    }
    let mask = try observation.generateScaledMaskForImage(forInstances: observation.allInstances, from: handler)
    let image = CIImage(cvPixelBuffer: mask)
    let context = CIContext(options: [.workingColorSpace: NSNull(), .outputColorSpace: NSNull()])
    guard let cg = context.createCGImage(image, from: image.extent, format: .L8, colorSpace: CGColorSpaceCreateDeviceGray()),
          let destination = CGImageDestinationCreateWithURL(output as CFURL, UTType.png.identifier as CFString, 1, nil) else {
        throw NSError(domain:"ChompSubject",code:3)
    }
    CGImageDestinationAddImage(destination,cg,nil)
    guard CGImageDestinationFinalize(destination) else { throw NSError(domain:"ChompSubject",code:4) }
}
do { try run() } catch { FileHandle.standardError.write(Data((error.localizedDescription+"\n").utf8)); exit(1) }
