import SwiftUI

@main struct FitApp: App { var body: some Scene { WindowGroup { Root().font(Type.body(16)).foregroundStyle(Color.ink).tint(.ink) } } }

/// Where the person is, and what is about to start.
@Observable final class Nav {
    static let shared = Nav()
    var tab = "today", paths: [String: [String]] = [:], plan: J?, brief: J?, account = false
    func go(_ p: String) {
        if ["today", "train", "food", "coach", "you"].contains(p) { paths[p] = []; tab = p; return }
        let t = p.hasPrefix("move-") ? tab : ["day", "plan"].contains(p) ? (tab == "you" ? "you" : "today") : "you"; tab = t; paths[t, default: []].append(p)
    }
    func start(_ key: String) {
        let st = Store.shared, s = Engine.shared.obj("session", J.text(st.state), key, Store.iso())
        guard s.ok else { st.tell("None of these poses suit the areas you want to protect. Try another flow."); return }
        if !s["left"].s.isEmpty { st.tell("Left out \(s["left"].s) to protect you") }
        if J(st.state["briefed"]).b { plan = s } else { brief = s }
    }
}

struct Root: View {
    @Bindable private var nav = Nav.shared; private let store = Store.shared; @Environment(\.scenePhase) private var phase
    private func path(_ t: String) -> Binding<[String]> { Binding { nav.paths[t] ?? [] } set: { nav.paths[t] = $0 } }
    private func stack<V: View>(_ t: String, _ icon: String, @ViewBuilder _ v: () -> V) -> some View {
        NavigationStack(path: path(t)) { v().toolbar(.hidden, for: .navigationBar).background(Color.page).navigationDestination(for: String.self) { Page(id: $0).background(Color.page).navigationBarTitleDisplayMode(.inline) } }.tabItem { Label(t.capitalized, systemImage: icon) }.tag(t)
    }
    var body: some View {
        Group {
            if store.hasPlan { TabView(selection: $nav.tab) {
                stack("today", "house") { Today() }; stack("train", "dumbbell") { Train() }; stack("food", "fork.knife") { Food() }; stack("coach", "bubble.left") { Coach() }; stack("you", "person") { You() }
            } } else { Welcome() }
        }
        .task { await store.start() }
        .onChange(of: phase) { if phase == .active { store.refresh() } }
        .sheet(isPresented: $nav.account) { NavigationStack { Account(done: { nav.account = false }).background(Color.page) }.font(Type.body(16)).foregroundStyle(Color.ink) }
        .sheet(isPresented: Binding { nav.brief != nil } set: { if !$0 { nav.brief = nil } }) { Brief { let s = nav.brief; store.state["briefed"] = true; store.save(sync: false); nav.brief = nil; Task { try? await Task.sleep(for: .seconds(0.6)); nav.plan = s } }.font(Type.body(16)).foregroundStyle(Color.ink) }
        .fullScreenCover(isPresented: Binding { nav.plan != nil } set: { if !$0 { nav.plan = nil } }) { if let p = nav.plan { SessionScreen(p) { nav.plan = nil; store.refresh() }.font(Type.body(16)) } }
        .overlay(alignment: .bottom) { if !store.toast.isEmpty { Text(store.toast).font(Type.body(15, 600)).foregroundStyle(Color.onBtn).padding(.horizontal, 18).padding(.vertical, 13).background(Color.btn, in: RoundedRectangle(cornerRadius: 16)).padding(.horizontal, 20).padding(.bottom, 96).transition(.move(edge: .bottom).combined(with: .opacity)) } }
        .animation(.snappy, value: store.toast)
        .onChange(of: store.toast) { if !store.toast.isEmpty { AccessibilityNotification.Announcement(store.toast).post() } }
    }
}

struct Brief: View { let ready: () -> Void
    var body: some View { ScrollView { VStack(alignment: .leading, spacing: 14) { H2("Before your first set"); Text("Prop your phone 2 to 3 metres away, at knee to waist height."); Text("Keep your whole body in the picture, in good light."); Text("Stop if you feel pain, dizziness or chest discomfort."); Soft("The camera cannot see everything, like a rounded back or how heavy your weight is. This is fitness coaching, not medical care. Your video never leaves this phone."); Btn("I am ready", wide: true, act: ready) }.padding(24) }.presentationDetents([.medium, .large]).presentationBackground(Color.card) } }

struct Page: View { let id: String
    var body: some View { switch id { case "day": Day(); case "plan": PlanBook(); case "challenges": Rewards(); case "progress": Progress(); case "settings": Settings(); case "account": Account(done: { Nav.shared.go("you") }); default: Move(id: String(id.dropFirst(5))) } } }

/// A scrolling page with a title.
struct Scroll<C: View>: View { let title: String; @ViewBuilder let c: () -> C; init(_ t: String, @ViewBuilder c: @escaping () -> C) { title = t; self.c = c }
    var body: some View { ScrollView { VStack(alignment: .leading, spacing: 16) { H1(title); c() }.padding(.horizontal, 20).padding(.vertical, 12).frame(maxWidth: .infinity, alignment: .leading) }.scrollDismissesKeyboard(.interactively).background(Color.page) } }
/// The coloured top of a page, with the coach in it.
struct Hero<T: View, A: View>: View { let color: Color, id: String; var high: CGFloat = 520; @ViewBuilder let top: () -> T; @ViewBuilder let acts: () -> A
    var body: some View { VStack(alignment: .leading, spacing: 10) { VStack(alignment: .leading, spacing: 8, content: top); Figure(id).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .trailing).padding(.leading, 70); Flow(gap: 10) { acts() } }.padding(20).frame(maxWidth: .infinity, minHeight: high, alignment: .topLeading).foregroundStyle(Color.plum).background(alignment: .bottom) { color.padding(.top, -900) } } }
