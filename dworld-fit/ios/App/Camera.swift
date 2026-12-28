import AVFoundation
import CoreImage
import MediaPipeTasksVision

/// One camera picture and the body points found in it. x is already multiplied by width / height.
nonisolated struct Seen: @unchecked Sendable { let image: CGImage?; let points: [Double]; let t: Double; let aspect: Double }

/// Finds a body in a picture. Everything stays on the phone.
nonisolated enum Tracker {
    static func open() throws -> PoseLandmarker {
        let o = PoseLandmarkerOptions(); o.baseOptions.modelAssetPath = Bundle.main.path(forResource: "pose_landmarker_lite", ofType: "task") ?? ""; o.runningMode = .video; o.numPoses = 1
        return try PoseLandmarker(options: o)
    }
    static func points(_ r: PoseLandmarkerResult, _ aspect: Double) -> [Double] {
        guard let p = r.landmarks.first else { return [] }
        return p.flatMap { [Double($0.x) * aspect, Double($0.y), $0.visibility?.doubleValue ?? 1] }
    }
}

nonisolated final class Camera: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate, @unchecked Sendable {
    private let session = AVCaptureSession(); private let q = DispatchQueue(label: "store.dworld.fit.camera", qos: .userInitiated); private let ci = CIContext(options: [.cacheIntermediates: false])
    private var pose: PoseLandmarker?; private var last = 0
    private let out: @Sendable (Seen) -> Void; private let fail: @Sendable (String) -> Void
    init(out: @escaping @Sendable (Seen) -> Void, fail: @escaping @Sendable (String) -> Void) { self.out = out; self.fail = fail }

    func start(front: Bool) { q.async { [self] in
        do {
            if pose == nil { pose = try Tracker.open() }
            session.beginConfiguration(); session.sessionPreset = .vga640x480
            session.inputs.forEach { session.removeInput($0) }; session.outputs.forEach { session.removeOutput($0) }
            let find: (AVCaptureDevice.Position) -> AVCaptureDevice? = { AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: $0) }
            guard let cam = find(front ? .front : .back) ?? find(front ? .back : .front) else { session.commitConfiguration(); fail("This device has no camera the coach can use."); return }
            let i = try AVCaptureDeviceInput(device: cam); if session.canAddInput(i) { session.addInput(i) }
            let o = AVCaptureVideoDataOutput(); o.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]; o.alwaysDiscardsLateVideoFrames = true; o.setSampleBufferDelegate(self, queue: q)
            if session.canAddOutput(o) { session.addOutput(o) }
            if let c = o.connection(with: .video) { if c.isVideoRotationAngleSupported(90) { c.videoRotationAngle = 90 }; if c.isVideoMirroringSupported { c.automaticallyAdjustsVideoMirroring = false; c.isVideoMirrored = false } }
            session.commitConfiguration(); session.startRunning()
        } catch { fail("The camera could not start. Close other camera apps and try again.") }
    } }
    func stop() { q.async { [self] in session.stopRunning(); pose = nil } }

    func captureOutput(_ output: AVCaptureOutput, didOutput b: CMSampleBuffer, from c: AVCaptureConnection) {
        guard let pose, let px = CMSampleBufferGetImageBuffer(b) else { return }
        let w = Double(CVPixelBufferGetWidth(px)), h = Double(CVPixelBufferGetHeight(px)), t = max(last + 1, Int(CACurrentMediaTime() * 1000)); last = t
        guard let r = try? pose.detect(videoFrame: MPImage(pixelBuffer: px), timestampInMilliseconds: t) else { return }
        let i = CIImage(cvPixelBuffer: px); out(Seen(image: ci.createCGImage(i, from: i.extent), points: Tracker.points(r, w / h), t: Double(t), aspect: w / h))
    }
}
