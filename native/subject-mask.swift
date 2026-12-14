import Foundation
import Vision
import CoreImage
import CoreVideo
import ImageIO
import UniformTypeIdentifiers

// The editor supplies a bounded, orientation-normalized PNG. Run independent
// semantic people and general foreground-instance requests on-device.
func aligned(_ pixelBuffer: CVPixelBuffer, to extent: CGRect) -> CIImage {
    let image = CIImage(cvPixelBuffer: pixelBuffer)
    let normalized = image.transformed(by: CGAffineTransform(translationX: -image.extent.minX, y: -image.extent.minY))
    return normalized.transformed(by: CGAffineTransform(scaleX: extent.width / normalized.extent.width, y: extent.height / normalized.extent.height))
        .transformed(by: CGAffineTransform(translationX: extent.minX, y: extent.minY)).cropped(to: extent)
}

// Reject an empty or near-empty semantic person response. One strong person
// anywhere in the frame is enough; no center/skin-color heuristic is used.
func hasPerson(_ buffer: CVPixelBuffer) -> Bool {
    guard CVPixelBufferGetPixelFormatType(buffer) == kCVPixelFormatType_OneComponent8 else { return false }
    CVPixelBufferLockBaseAddress(buffer, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(buffer, .readOnly) }
    guard let base = CVPixelBufferGetBaseAddress(buffer) else { return false }
    let width = CVPixelBufferGetWidth(buffer), height = CVPixelBufferGetHeight(buffer), stride = CVPixelBufferGetBytesPerRow(buffer)
    var strong = 0
    for y in 0..<height {
        let row = base.advanced(by: y * stride).assumingMemoryBound(to: UInt8.self)
        for x in 0..<width where row[x] >= 180 { strong += 1 }
    }
    return strong >= max(4, width * height / 2000)
}

func run() throws {
    guard CommandLine.arguments.count == 3 else { throw NSError(domain:"ChompSubject",code:1) }
    let input = URL(fileURLWithPath: CommandLine.arguments[1])
    let output = URL(fileURLWithPath: CommandLine.arguments[2])
    guard let source = CIImage(contentsOf: input), !source.extent.isEmpty else { throw NSError(domain:"ChompSubject",code:1) }
    let extent = source.extent
    let foregroundHandler = VNImageRequestHandler(url: input, options: [:])
    let foreground = VNGenerateForegroundInstanceMaskRequest()
    var general: CIImage?
    do {
        try foregroundHandler.perform([foreground])
        if let observation = foreground.results?.first, !observation.allInstances.isEmpty {
            general = aligned(try observation.generateScaledMaskForImage(forInstances: observation.allInstances, from: foregroundHandler), to: extent)
        }
    } catch { /* Person segmentation remains independently available. */ }

    let personHandler = VNImageRequestHandler(url: input, options: [:])
    let person = VNGeneratePersonSegmentationRequest()
    person.qualityLevel = .accurate
    person.outputPixelFormat = kCVPixelFormatType_OneComponent8
    var people: CIImage?
    do {
        try personHandler.perform([person])
        if let observation = person.results?.first, hasPerson(observation.pixelBuffer) {
            people = aligned(observation.pixelBuffer, to: extent)
        }
    } catch { /* General foreground remains independently available. */ }

    // Preserve every detected person, including limbs or people omitted by
    // instance saliency, while retaining other foreground objects. Neither
    // request can erase confident pixels from the other.
    let image: CIImage
    if let general = general, let people = people {
        image = general.applyingFilter("CIMaximumCompositing", parameters: [kCIInputBackgroundImageKey: people]).cropped(to: extent)
    } else if let people = people { image = people }
    else if let general = general { image = general }
    else { throw NSError(domain:"ChompSubject",code:2,userInfo:[NSLocalizedDescriptionKey:"No foreground subject detected."]) }

    let context = CIContext(options: [.workingColorSpace: NSNull(), .outputColorSpace: NSNull()])
    guard let cg = context.createCGImage(image, from: extent, format: .L8, colorSpace: CGColorSpaceCreateDeviceGray()),
          let destination = CGImageDestinationCreateWithURL(output as CFURL, UTType.png.identifier as CFString, 1, nil) else {
        throw NSError(domain:"ChompSubject",code:3)
    }
    CGImageDestinationAddImage(destination,cg,nil)
    guard CGImageDestinationFinalize(destination) else { throw NSError(domain:"ChompSubject",code:4) }
}
do { try run() } catch { FileHandle.standardError.write(Data((error.localizedDescription+"\n").utf8)); exit(1) }
