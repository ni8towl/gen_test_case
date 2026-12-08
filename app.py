"""Interlocking Test Generator: the window. The logic lives in engine.py."""
import os, shutil, sys, threading, tkinter as tk
from tkinter import filedialog
import customtkinter as ctk
from PIL import Image
import core

VERSION = "1.0"
# every colour is a pair: (light version, dark version)
BG, SIDE, PANEL, FIELD, LINE = ("#F1F4F9", "#0A0E1A"), ("#E4E9F2", "#0E1424"), ("#FFFFFF", "#131A2C"), ("#F6F8FC", "#070A13"), ("#AEB9CE", "#3A4668")
WHITE, TEXT, HINT = ("#0A0E1A", "#FFFFFF"), ("#27324D", "#DCE2F0"), ("#46526E", "#B4BDD3")   # all pass 7:1 on their panels
CYAN, CORAL, MINT, AMBER = ("#0E7490", "#06B6D4"), ("#C2410C", "#F97316"), ("#047857", "#10B981"), ("#B45309", "#FBBF24")
BLUE, PURPLE = ("#1D4ED8", "#60A5FA"), ("#6D28D9", "#A78BFA")
FILL, FILL_H = "#06B6D4", "#22D3EE"                      # the bright cyan, used as a fill under dark text
BTN, BTN_H, GATE, ON_FILL = ("#D5DCEA", "#24304F"), ("#C2CCDF", "#2F3E66"), ("#EDF1F8", "#1B2440"), "#04121A"


def pick(c):
    return c if isinstance(c, str) else c[0 if ctk.get_appearance_mode() == "Light" else 1]


FONT = "Segoe UI" if sys.platform == "win32" else "Inter"
MONO = "Consolas" if sys.platform == "win32" else "DejaVu Sans Mono"
STEPS = ["Logic", "Signals", "Substation file", "Generate"]


def res(*p):
    base = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
    return os.path.join(base, *p)


def _settings_file():
    base = os.environ.get("APPDATA") or os.path.join(os.path.expanduser("~"), ".config")
    return os.path.join(base, "InterlockingTestGenerator", "mode.txt")


def load_mode():
    try:
        m = open(_settings_file()).read().strip()
        return m if m in ("light", "dark") else "dark"
    except Exception:
        return "dark"


def save_mode(mode):
    try:
        os.makedirs(os.path.dirname(_settings_file()), exist_ok=True)
        open(_settings_file(), "w").write(mode)
    except Exception:
        pass


def F(size, bold=False):
    return ctk.CTkFont(family=FONT, size=size, weight="bold" if bold else "normal")


class Card(ctk.CTkFrame):
    def __init__(self, master, title=None, **kw):
        super().__init__(master, fg_color=PANEL, corner_radius=10, **kw)
        if title:
            ctk.CTkLabel(self, text=title.upper(), font=F(12, True), text_color=TEXT).pack(anchor="w", padx=18, pady=(12, 4))


def entry(master, var, mono=False, **kw):
    return ctk.CTkEntry(master, textvariable=var, fg_color=FIELD, border_color=LINE, border_width=1, text_color=WHITE,
                        font=ctk.CTkFont(family=MONO, size=13) if mono else F(14), height=36, **kw)


def button(master, text, cmd, primary=False, **kw):
    return ctk.CTkButton(master, text=text, command=cmd, height=40, corner_radius=7, font=F(14, True),
                         fg_color=FILL if primary else BTN, hover_color=FILL_H if primary else BTN_H,
                         text_color=ON_FILL if primary else WHITE, **kw)


class App(ctk.CTk):
    def __init__(self):
        super().__init__(fg_color=BG)
        self.title("Interlocking Test Generator")
        self.geometry("1200x760")
        self.minsize(1100, 720)
        try:
            self.iconbitmap(res("assets", "app.ico"))
        except Exception:
            pass
        self.plc = None            # result of core.read_plc, or None when the logic is typed
        self.n = 0
        self.rows = []             # (name, StringVar, source label, original value)
        self.v_plc, self.v_formula = tk.StringVar(), tk.StringVar()
        self.v_out, self.v_cmd = tk.StringVar(), tk.StringVar()
        self.v_scd, self.v_name = tk.StringVar(), tk.StringVar(value="Interlocking_test")
        self.v_folder = tk.StringVar(value=os.path.join(os.path.expanduser("~"), "Documents", "Interlocking Tests"))
        self.v_type = tk.StringVar(value="Switchgear (open / closed)")
        self.v_n = tk.StringVar(value="2")
        self.step = 0
        self._side()
        self.body = ctk.CTkFrame(self, fg_color=BG, corner_radius=0)
        self.body.pack(side="left", fill="both", expand=True, padx=34, pady=(26, 22))
        self.pages = [self._page_logic(), self._page_signals(), self._page_scd(), self._page_result()]
        self.show(0)

    # ------------------------------------------------------------------ frame
    def _side(self):
        s = ctk.CTkFrame(self, fg_color=SIDE, corner_radius=0, width=260)
        s.pack(side="left", fill="y")
        s.pack_propagate(False)
        ctk.CTkLabel(s, text="Interlocking\nTest Generator", font=F(19, True), text_color=WHITE, justify="left").pack(anchor="w", padx=24, pady=(26, 0))
        ctk.CTkLabel(s, text=f"version {VERSION}", font=F(12), text_color=HINT).pack(anchor="w", padx=24, pady=(2, 20))
        self.side_rows = []
        for i, name in enumerate(STEPS):
            row = ctk.CTkFrame(s, fg_color="transparent", corner_radius=0, height=50)
            row.pack(fill="x")
            row.pack_propagate(False)
            bar = ctk.CTkFrame(row, fg_color="transparent", width=4, corner_radius=0)
            bar.pack(side="left", fill="y")
            dot = ctk.CTkLabel(row, text=str(i + 1), width=28, height=28, corner_radius=14, font=F(12, True), fg_color=BTN, text_color=WHITE)
            dot.pack(side="left", padx=(20, 12))
            lab = ctk.CTkLabel(row, text=name, font=F(14), text_color=HINT)
            lab.pack(side="left")
            self.side_rows.append((row, bar, dot, lab))
        foot = ctk.CTkFrame(s, fg_color="transparent")
        foot.pack(side="bottom", fill="x", padx=22, pady=20)
        self.sw_dark = ctk.CTkSwitch(s, text="Dark mode", font=F(13), text_color=TEXT, progress_color=FILL, button_color=("#46526E", "#FFFFFF"),
                                     button_hover_color=("#27324D", "#DCE2F0"), fg_color=LINE, command=self.toggle_mode)
        self.sw_dark.pack(side="bottom", anchor="w", padx=24, pady=(0, 4))
        if ctk.get_appearance_mode() == "Dark":
            self.sw_dark.select()
        top = ctk.CTkFrame(foot, fg_color="transparent")
        top.pack(anchor="w")
        try:
            ctk.CTkLabel(top, text="", image=ctk.CTkImage(Image.open(res("assets", "owl_light.png")), Image.open(res("assets", "owl.png")), size=(44, 44))).pack(side="left")
        except Exception:
            pass
        ctk.CTkLabel(top, text="Ni8towl", font=F(18, True), text_color=WHITE).pack(side="left", padx=10)
        ctk.CTkLabel(foot, text="Engineering the modern grid", font=F(12), text_color=CYAN).pack(anchor="w", pady=(6, 0))

    def toggle_mode(self):
        mode = "dark" if self.sw_dark.get() else "light"
        ctk.set_appearance_mode(mode)
        save_mode(mode)
        self.after(30, self.draw)

    def show(self, i):
        self.step = i
        for p in self.pages:
            p.pack_forget()
        self.pages[i].pack(fill="both", expand=True)
        for k, (row, bar, dot, lab) in enumerate(self.side_rows):
            on, done = k == i, k < i
            row.configure(fg_color=PANEL if on else "transparent")
            bar.configure(fg_color=FILL if on else "transparent")
            dot.configure(text="✓" if done else str(k + 1), fg_color="#10B981" if done else (FILL if on else BTN),
                          text_color=ON_FILL if (done or on) else WHITE)
            lab.configure(text_color=WHITE if on else (TEXT if done else HINT), font=F(14, on))

    def _head(self, page, title, sub):
        ctk.CTkLabel(page, text=title, font=F(25, True), text_color=WHITE).pack(anchor="w")
        ctk.CTkLabel(page, text=sub, font=F(14), text_color=TEXT).pack(anchor="w", pady=(2, 16))

    def _foot(self, page, hint, buttons):
        f = ctk.CTkFrame(page, fg_color="transparent")
        f.pack(side="bottom", fill="x")
        msg = ctk.CTkLabel(f, text=hint, font=F(13), text_color=HINT, justify="left", wraplength=430, anchor="w")
        msg.pack(side="left")
        for text, cmd, primary in reversed(buttons):
            button(f, text, cmd, primary, width=160 if len(text) > 14 else 130).pack(side="right", padx=(10, 0))
        page.msg, page.hint = msg, hint
        return f

    def say(self, text=None, bad=True):
        m = self.pages[self.step]
        m.msg.configure(text=text or m.hint, text_color=(AMBER if bad else MINT) if text else HINT)

    # ------------------------------------------------------------------ 1 logic
    def _page_logic(self):
        p = ctk.CTkFrame(self.body, fg_color="transparent")
        self._head(p, "Where does the logic come from?", "Import a function block diagram, or type the logic yourself.")
        self._foot(p, 'No file? Choose "Type the logic". To try the tool, choose "Load the example".',
                   [("Load the example", self.example, False), ("Type the logic", self.manual_logic, False), ("Next", self.next_logic, True)])
        c = Card(p, "IEC 61131-3 file (PLCopen XML)")
        c.pack(fill="x", pady=(0, 12))
        r = ctk.CTkFrame(c, fg_color="transparent")
        r.pack(fill="x", padx=18, pady=(0, 14))
        e = entry(r, self.v_plc, state="readonly")
        e.pack(side="left", fill="x", expand=True)
        button(r, "Browse", self.browse_plc, width=100).pack(side="left", padx=10)
        self.l_plc = ctk.CTkLabel(r, text="", font=F(13, True), text_color=MINT, width=230, anchor="w")
        self.l_plc.pack(side="left")
        self.c_draw = Card(p, "Logic read from the file")
        self.c_draw.pack(fill="both", expand=True, pady=(0, 12))
        self.canvas = tk.Canvas(self.c_draw, bg=pick(PANEL), highlightthickness=0, height=230)
        self.canvas.pack(fill="both", expand=True, padx=14, pady=(0, 10))
        self.canvas.bind("<Configure>", lambda e: self.draw())
        c = Card(p, "Logic formula")
        c.pack(fill="x", pady=(0, 14))
        r = ctk.CTkFrame(c, fg_color="transparent")
        r.pack(fill="x", padx=18, pady=(0, 14))
        self.f_n = ctk.CTkFrame(r, fg_color="transparent")
        ctk.CTkLabel(self.f_n, text="Inputs", font=F(13), text_color=TEXT).pack(side="left", padx=(0, 8))
        ctk.CTkOptionMenu(self.f_n, variable=self.v_n, values=[str(i) for i in range(1, core.MAX_INPUTS + 1)], width=70, height=36,
                          fg_color=BTN, button_color=BTN_H, button_hover_color=BTN_H, text_color=WHITE, font=F(14), command=self.set_n).pack(side="left", padx=(0, 12))
        entry(r, self.v_formula, mono=True).pack(side="left", fill="x", expand=True)
        return p

    def browse_plc(self):
        path = filedialog.askopenfilename(title="Select the PLCopen XML file", filetypes=[("PLCopen XML", "*.xml")])
        if path:
            self.load_plc(path)

    def load_plc(self, path):
        try:
            plc = core.read_plc(path)
        except Exception as e:
            self.l_plc.configure(text="✕ not readable", text_color=AMBER)
            return self.say(str(e) if isinstance(e, ValueError) else "This file is not a PLCopen XML export.")
        if plc["unsupported"]:
            self.l_plc.configure(text="✕ block not supported", text_color=AMBER)
            return self.say("This logic uses blocks the tool cannot test: " + ", ".join(plc["unsupported"]) + ". It handles AND, OR and XOR.")
        self.plc, self.n = plc, len(plc["inputs"])
        self.f_n.pack_forget()
        self.v_plc.set(os.path.basename(path))
        self.v_formula.set(plc["formula"])
        self.v_out.set(plc["output"]["address"])
        self.l_plc.configure(text=f"✓ {self.n} input{'s' if self.n != 1 else ''}, 1 output", text_color=MINT)
        self.build_rows([(d["name"], d["address"]) for d in plc["inputs"]])
        self.say()
        self.draw()

    def example(self):
        self.load_plc(res("examples", "interlocking_FBD_61131-3.xml"))
        if not self.plc:
            return
        self.v_cmd.set("AA1D1Q01Q1QB1/CSWI1.Pos")
        self.load_scd(res("examples", "20240610_NUCBX1.scd"))
        self.say("Example loaded: the logic, the signals and the SCD file. Choose Next.", bad=False)

    def manual_logic(self):
        self.plc = None
        self.v_plc.set("")
        self.l_plc.configure(text="")
        self.f_n.pack(side="left", before=self.f_n.master.winfo_children()[-1])
        self.set_n(self.v_n.get())

    def set_n(self, n):
        self.n = int(n)
        self.v_formula.set(" or ".join(f"Input{i + 1}" for i in range(self.n)))
        self.build_rows([(f"Input{i + 1}", "") for i in range(self.n)])
        self.v_out.set("")
        self.draw()

    def next_logic(self):
        if not self.n:
            return self.say('Choose a file first, or choose "Type the logic".')
        err = core.check_formula(self.v_formula.get().strip(), self.n)
        if err:
            return self.say(err)
        self.say()
        self.show(1)

    # ------------------------------------------------------------------ drawing
    def draw(self):
        cv = self.canvas
        cv.delete("all")
        cv.configure(bg=pick(PANEL))
        CYAN_, TEXT_, WHITE_, PANEL_ = pick(CYAN), pick(TEXT), pick(WHITE), pick(PANEL)
        W, H = max(cv.winfo_width(), 600), max(cv.winfo_height(), 200)
        if not self.plc:
            cv.create_text(W / 2, H / 2, text="The logic is typed by hand. No diagram." if self.n else "Choose a file to see its logic here.",
                           fill=TEXT_, font=(FONT, 13))
            return
        g, names = self.plc["graph"], [d["name"] for d in self.plc["inputs"]]
        ids = {i: nm for i, nm in g["in_ids"].items()}
        depth = {}

        def dep(k):
            if k in ids:
                return 0
            if k not in depth:
                depth[k] = 1 + max([dep(r) for r, _ in g["block_inputs"].get(k, [])] or [0])
            return depth[k]
        for b in g["blocks"]:
            dep(b)
        maxd = max(depth.values() or [0])
        rowh = min(36, (H - 16) / max(len(names), 1))
        pw, ph = 112, min(28, rowh - 6)
        y_of, x_out = {}, {}
        order = {nm: i for i, nm in enumerate(names)}
        for k, nm in ids.items():
            y_of[k] = 8 + rowh * order.get(nm, 0) + rowh / 2
            x_out[k] = 20 + pw
        colw = max(120, min(190, (W - 20 - pw - 150 - 60) / max(maxd, 1)))
        bw = 86
        geo = {}
        for d in range(1, maxd + 1):
            col = sorted([b for b in g["blocks"] if depth[b] == d], key=lambda b: sum(y_of[r] for r, _ in g["block_inputs"][b]) / max(len(g["block_inputs"][b]), 1))
            last = -1e9
            for b in col:
                srcs = g["block_inputs"][b]
                h = max(46, 18 * len(srcs) + 14)
                y = sum(y_of[r] for r, _ in srcs) / max(len(srcs), 1)
                y = max(y, last + h / 2 + 10, h / 2 + 4)
                last = y + h / 2
                x = 20 + pw + 60 + (d - 1) * colw
                geo[b] = (x, y, h)
                y_of[b], x_out[b] = y, x + bw
        # wires first
        lane = {}
        for b, (x, y, h) in geo.items():
            srcs = sorted(g["block_inputs"][b], key=lambda s: y_of[s[0]])
            for j, (r, neg) in enumerate(srcs):
                py = y - h / 2 + (j + 1) * h / (len(srcs) + 1)
                lane[b] = lane.get(b, 0) + 1
                mx = x - 14 - 9 * (len(srcs) - abs(2 * j - (len(srcs) - 1))) / 2
                x2 = x - (9 if neg else 0)
                cv.create_line(x_out[r], y_of[r], mx, y_of[r], mx, py, x2, py, fill=CYAN_, width=2, arrow=tk.NONE if neg else tk.LAST, arrowshape=(9, 10, 4), joinstyle="round")
                if neg:
                    cv.create_oval(x - 9, py - 4.5, x, py + 4.5, outline=CYAN_, width=2, fill=PANEL_)
        src = g["out_src"]
        xo = max(x_out.values()) + 50
        cv.create_line(x_out[src], y_of[src], xo, y_of[src], fill=CYAN_, width=2, arrow=tk.LAST, arrowshape=(9, 10, 4))
        self._pill(xo, y_of[src], 104, ph, self.plc["output"]["name"], "#10B981", ON_FILL, fill="#10B981")
        for k, nm in ids.items():
            self._pill(20, y_of[k], pw, ph, nm, pick(CORAL), WHITE_)
        for b, (x, y, h) in geo.items():
            t = g["blocks"][b].upper()
            self._round(x, y - h / 2, x + bw, y + h / 2, 8, fill=pick(GATE), outline=pick({"AND": AMBER, "OR": BLUE, "XOR": PURPLE}.get(t, WHITE)), width=2)
            cv.create_text(x + bw / 2, y, text=t, fill=WHITE_, font=(FONT, 12, "bold"))

    def _round(self, x1, y1, x2, y2, r, **kw):
        pts = [x1 + r, y1, x2 - r, y1, x2, y1, x2, y1 + r, x2, y2 - r, x2, y2, x2 - r, y2, x1 + r, y2, x1, y2, x1, y2 - r, x1, y1 + r, x1, y1]
        return self.canvas.create_polygon(pts, smooth=True, **kw)

    def _pill(self, x, yc, w, h, text, outline, fg, fill=None):
        plain = fill is None
        fill = pick(GATE) if plain else fill
        self._round(x, yc - h / 2, x + w, yc + h / 2, h / 2, fill=fill, outline=outline, width=2)
        self.canvas.create_text(x + w / 2, yc, text=text if len(text) <= 13 else text[:12] + "…", fill=fg, font=(FONT, 11, "normal" if plain else "bold"))

    # ------------------------------------------------------------------ 2 signals
    def _page_signals(self):
        p = ctk.CTkFrame(self.body, fg_color="transparent")
        self._head(p, "Check the signals", "The IEC 61850 address of each input and output. Change any of them, or type them if the file has none.")
        self._foot(p, "The list follows the logic: one row for each input, up to 10.", [("Back", lambda: self.show(0), False), ("Next", self.next_signals, True)])
        c = Card(p)
        c.pack(fill="x", pady=(0, 12))
        h = ctk.CTkFrame(c, fg_color="transparent")
        h.pack(fill="x", padx=16, pady=(10, 0))
        for text, w in (("NAME", 96), ("ROLE", 90)):
            ctk.CTkLabel(h, text=text, font=F(11, True), text_color=HINT, width=w, anchor="w").pack(side="left")
        ctk.CTkLabel(h, text="IEC 61850 ADDRESS", font=F(11, True), text_color=HINT, anchor="w").pack(side="left")
        ctk.CTkLabel(h, text="SOURCE", font=F(11, True), text_color=HINT, width=120, anchor="e").pack(side="right")
        self.f_rows = ctk.CTkFrame(c, fg_color="transparent")
        self.f_rows.pack(fill="x", padx=16, pady=(2, 10))
        c = Card(p)
        c.pack(fill="x", pady=(0, 12))
        f = ctk.CTkFrame(c, fg_color="transparent")
        f.pack(fill="x", padx=16, pady=10)
        self.l_out = self._sig_row(f, "Output1", "Assess", self.v_out, "out")
        self.e_cmd_src = self._sig_row(f, "Send1", "Command", self.v_cmd, "cmd")
        c = Card(p)
        c.pack(fill="x")
        f = ctk.CTkFrame(c, fg_color="transparent")
        f.pack(fill="x", padx=16, pady=12)
        ctk.CTkLabel(f, text="TEST TYPE", font=F(12, True), text_color=TEXT, width=100, anchor="w").pack(side="left")
        ctk.CTkSegmentedButton(f, values=["Single point (true / false)", "Switchgear (open / closed)"], variable=self.v_type, height=38, font=F(13, True),
                               fg_color=FIELD, selected_color=FILL, selected_hover_color=FILL_H, unselected_color=FIELD, unselected_hover_color=BTN,
                               text_color=WHITE, command=lambda v: self.type_changed()).pack(side="left")
        self.l_type = ctk.CTkLabel(f, text="", font=F(13), text_color=HINT)
        self.l_type.pack(side="left", padx=14)
        return p

    def _sig_row(self, master, name, role, var, key):
        r = ctk.CTkFrame(master, fg_color="transparent")
        r.pack(fill="x", pady=2)
        ctk.CTkLabel(r, text=name, font=F(14, True), text_color=WHITE, width=96, anchor="w").pack(side="left")
        ctk.CTkLabel(r, text=role, font=F(13), text_color=TEXT, width=90, anchor="w").pack(side="left")
        src = ctk.CTkLabel(r, text="", font=F(12), text_color=HINT, width=120, anchor="e")
        src.pack(side="right")
        e = entry(r, var, mono=True)
        e.pack(side="left", fill="x", expand=True)
        r.entry = e
        if key == "cmd":
            self.e_cmd = e
        return src

    def build_rows(self, items):
        for w in self.f_rows.winfo_children():
            w.destroy()
        self.rows = []
        for i, (name, addr) in enumerate(items):
            v = tk.StringVar(value=addr)
            shown = f"Input{i + 1}"
            src = self._sig_row(self.f_rows, shown, "Control", v, "in")
            self.rows.append((shown, v, src, addr))
            v.trace_add("write", lambda *a: self.mark_sources())
        self._orig_out = self.v_out.get() if self.plc else ""
        if not getattr(self, "_traced", False):
            self.v_out.trace_add("write", lambda *a: self.mark_sources())
            self.v_cmd.trace_add("write", lambda *a: self.mark_sources())
            self._traced = True
        self.after(10, self.mark_sources)

    def mark_sources(self):
        def tag(lab, val, orig):
            lab.configure(text="" if not val.strip() else ("from the file" if (orig and val == orig) else "typed by you"))
        for _, v, src, orig in self.rows:
            tag(src, v.get(), orig)
        if hasattr(self, "l_out"):
            tag(self.l_out, self.v_out.get(), self.plc["output"]["address"] if self.plc else "")
            tag(self.e_cmd_src, self.v_cmd.get(), "")

    def type_changed(self):
        sw = self.v_type.get().startswith("Switchgear")
        self.e_cmd.configure(state="normal" if sw else "disabled", text_color=WHITE if sw else HINT)
        self.l_type.configure(text="" if sw else "The command signal is not used for this test type.")

    def next_signals(self):
        sw = self.v_type.get().startswith("Switchgear")
        need = [(n, v.get().strip()) for n, v, _, _ in self.rows] + [("Output1", self.v_out.get().strip())] + ([("Send1", self.v_cmd.get().strip())] if sw else [])
        empty = [n for n, a in need if not a]
        if empty:
            return self.say("Type the address of " + ", ".join(empty) + ".")
        bad = [n for n, a in need if "/" not in a]
        if bad:
            return self.say("The address of " + ", ".join(bad) + " needs the form Device/LogicalNode.DataObject.")
        self.say()
        self.show(2)

    # ------------------------------------------------------------------ 3 scd
    def _page_scd(self):
        p = ctk.CTkFrame(self.body, fg_color="transparent")
        self._head(p, "Choose the substation file", "The tool checks every signal against the SCD file.")
        self._foot(p, "No Excel file is needed.", [("Back", lambda: self.show(1), False), ("Generate", self.generate, True)])
        c = Card(p, "Substation file (SCD)")
        c.pack(fill="x", pady=(0, 12))
        r = ctk.CTkFrame(c, fg_color="transparent")
        r.pack(fill="x", padx=18, pady=(0, 14))
        entry(r, self.v_scd, state="readonly").pack(side="left", fill="x", expand=True)
        button(r, "Browse", self.browse_scd, width=100).pack(side="left", padx=10)
        self.l_scd = ctk.CTkLabel(r, text="", font=F(13, True), text_color=MINT, width=230, anchor="w")
        self.l_scd.pack(side="left")
        r = ctk.CTkFrame(c, fg_color="transparent")
        r.pack(fill="x", padx=18, pady=(0, 12))
        ctk.CTkLabel(r, text="No SCD file at hand?", font=F(13), text_color=HINT).pack(side="left")
        ctk.CTkButton(r, text="Save the example SCD file", command=self.save_example_scd, height=30, corner_radius=7, font=F(13, True),
                      fg_color=BTN, hover_color=BTN_H, text_color=WHITE).pack(side="left", padx=10)
        c = Card(p, "Device under test")
        c.pack(fill="x", pady=(0, 12))
        self.l_dut = ctk.CTkLabel(c, text="Shown after you choose the SCD file", font=ctk.CTkFont(family=MONO, size=14), text_color=TEXT)
        self.l_dut.pack(anchor="w", padx=18, pady=(0, 14))
        c = Card(p, "Name of the test plan")
        c.pack(fill="x", pady=(0, 12))
        r = ctk.CTkFrame(c, fg_color="transparent")
        r.pack(fill="x", padx=18, pady=(0, 6))
        entry(r, self.v_name).pack(side="left", fill="x", expand=True)
        button(r, "Save in...", self.pick_folder, width=110).pack(side="left", padx=(10, 0))
        ctk.CTkLabel(c, textvariable=self.v_folder, font=F(12), text_color=HINT).pack(anchor="w", padx=18, pady=(0, 12))
        return p

    def addresses(self):
        sw = self.v_type.get().startswith("Switchgear")
        a = [v.get().strip() for _, v, _, _ in self.rows] + [self.v_out.get().strip()]
        return a + ([self.v_cmd.get().strip()] if sw else [])

    def browse_scd(self):
        path = filedialog.askopenfilename(title="Select the SCD file", filetypes=[("SCD files", "*.scd")])
        if path:
            self.load_scd(path)

    def load_scd(self, path):
        self.scd_path, self.scd_ok = path, False
        self.v_scd.set(os.path.basename(path))
        try:
            parent, missing = core.check_scd(path, self.addresses(), self.v_out.get().strip())
        except Exception:
            self.l_scd.configure(text="✕ not readable", text_color=AMBER)
            return self.say("This file is not a readable SCD file.")
        self.l_dut.configure(text=parent or "Not found", text_color=WHITE if parent else AMBER)
        if missing:
            self.l_scd.configure(text=f"✕ {len(missing)} not found", text_color=AMBER)
            return self.say("Not in the SCD file: " + ", ".join(missing[:3]) + (" and more." if len(missing) > 3 else "."))
        if not parent:
            self.l_scd.configure(text="✕ device not found", text_color=AMBER)
            return self.say("No device in the SCD file matches the output signal.")
        self.scd_ok = True
        self.l_scd.configure(text=f"✓ all {len(self.addresses())} signals found", text_color=MINT)
        self.say()

    def save_example_scd(self):
        path = filedialog.asksaveasfilename(title="Save the example SCD file", initialfile="20240610_NUCBX1.scd", defaultextension=".scd", filetypes=[("SCD files", "*.scd")])
        if path:
            shutil.copyfile(res("examples", "20240610_NUCBX1.scd"), path)
            self.say("Example SCD file saved.", bad=False)

    def pick_folder(self):
        d = filedialog.askdirectory(title="Save the test plan in")
        if d:
            self.v_folder.set(os.path.normpath(d))

    # ------------------------------------------------------------------ 4 generate
    def generate(self):
        if not self.v_scd.get():
            return self.say("Choose the SCD file first.")
        self.load_scd(self.scd_path)
        if not self.scd_ok:
            return
        name = self.v_name.get().strip()
        if not name or any(ch in name for ch in '\\/:*?"<>|'):
            return self.say("Give the test plan a name without these characters: \\ / : * ? \" < > |")
        sw = self.v_type.get().startswith("Switchgear")
        os.makedirs(self.v_folder.get(), exist_ok=True)
        out = os.path.join(self.v_folder.get(), name + ".json")
        self.say("Working.", bad=False)
        box = {}

        def work():
            try:
                box["n"], box["bad"] = core.generate(self.v_formula.get().strip(), [v.get().strip() for _, v, _, _ in self.rows], self.v_out.get().strip(),
                                                     self.v_cmd.get().strip() if sw else None, 2 if sw else 1, self.scd_path, out)
            except Exception as e:
                box["err"] = e
        th = threading.Thread(target=work, daemon=True)
        th.start()

        def poll():
            if th.is_alive():
                return self.after(150, poll)
            if "err" in box:
                return self.say("The test plan could not be made: " + str(box["err"])[:160])
            self.say()
            self.done(out, box["n"], not box["bad"])
        poll()

    def _page_result(self):
        p = ctk.CTkFrame(self.body, fg_color="transparent")
        self._head(p, "Test plan ready", "Every combination of the inputs is now a test step.")
        self._foot(p, "Next: import the JSON file into your test tool.", [("New test", lambda: self.show(0), False), ("Close", self.destroy, True)])
        c = Card(p)
        c.pack(fill="x", pady=(0, 12))
        r = ctk.CTkFrame(c, fg_color="transparent")
        r.pack(fill="x", padx=20, pady=16)
        self.stats = []
        for cap in ("test steps created", "inputs controlled", "format check"):
            f = ctk.CTkFrame(r, fg_color="transparent")
            f.pack(side="left", expand=True, fill="x")
            big = ctk.CTkLabel(f, text="", font=F(52, True), text_color=WHITE)
            big.pack(anchor="w")
            ctk.CTkLabel(f, text=cap, font=F(14), text_color=TEXT).pack(anchor="w")
            self.stats.append(big)
        c = Card(p, "Result file")
        c.pack(fill="x", pady=(0, 12))
        r = ctk.CTkFrame(c, fg_color="transparent")
        r.pack(fill="x", padx=18, pady=(0, 14))
        self.v_result = tk.StringVar()
        entry(r, self.v_result, mono=True, state="readonly").pack(side="left", fill="x", expand=True)
        button(r, "Open folder", self.open_folder, width=120).pack(side="left", padx=(10, 0))
        c = Card(p, "What happened")
        c.pack(fill="both", expand=True, pady=(0, 14))
        self.t_log = ctk.CTkTextbox(c, fg_color=FIELD, text_color=TEXT, font=ctk.CTkFont(family=MONO, size=13), height=120, corner_radius=8)
        self.t_log.pack(fill="both", expand=True, padx=18, pady=(0, 14))
        return p

    def done(self, out, steps, valid):
        self.v_result.set(out)
        self.stats[0].configure(text=str(steps))
        self.stats[1].configure(text=str(self.n))
        self.stats[2].configure(text="✓" if valid else "✕", text_color=MINT if valid else AMBER)
        lines = [f"Read {len(self.addresses())} signal addresses", f"Device under test: {self.l_dut.cget('text')}", "All signal addresses found in the SCD file",
                 f"Built {2 ** self.n} input combinations and 1 starting step", f"Wrote {os.path.basename(out)}" + (" and checked it against the schema" if valid else "")]
        self.t_log.configure(state="normal")
        self.t_log.delete("1.0", "end")
        self.t_log.insert("1.0", "\n".join(lines))
        self.t_log.configure(state="disabled")
        self.show(3)

    def open_folder(self):
        d = os.path.dirname(self.v_result.get())
        if sys.platform == "win32":
            os.startfile(d)


if __name__ == "__main__":
    ctk.set_appearance_mode(load_mode())
    App().mainloop()
