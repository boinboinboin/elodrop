# The top 20 juniors of each age group (U17, U15, U13), in each discipline and in the combined score, from all their
# matches, senior and junior: the rankings (pipeline/data/ratings.json and the senior lists of data/combined.json,
# as on /rankings and /rankings/combined) by birth year. In a season starting in year S, Un is everyone born in
# S - (n - 1) or later, as the U19 list is (rate.mjs bornFrom). The combined score is against the whole field, adults
# included, not the age group's own. For comparison, each player's rank in the same age group from junior matches
# only (data/junior.json and the junior lists of data/combined.json, as on /rankings/junior).
#
# Usage: python3 index.py     writes index.json, index.txt and index.xlsx (to share: one sheet per age group, with an
#                             About sheet) next to this file, after a local pipeline run
import json, os, zipfile
from xml.sax.saxutils import escape

HERE = os.path.dirname(os.path.abspath(__file__))
D = os.path.join(HERE, "..", "..", "pipeline", "data")
TOP = 20
AGES = [17, 15, 13]
# (key, label, pool in junior.json, gender kept: mixed doubles ranks boys and girls separately)
LISTS = [
    ("boysSingles", "Boys' singles", "men", None),
    ("girlsSingles", "Girls' singles", "women", None),
    ("boysDoubles", "Boys' doubles", "mensDoubles", None),
    ("girlsDoubles", "Girls' doubles", "womensDoubles", None),
    ("mixedBoys", "Mixed doubles, boys", "mixedDoubles", "M"),
    ("mixedGirls", "Mixed doubles, girls", "mixedDoubles", "K"),
]

junior = json.load(open(f"{D}/junior.json"))
ratings = json.load(open(f"{D}/ratings.json"))["pools"]
combined = json.load(open(f"{D}/combined.json"))
births = {int(k): v for k, v in json.load(open(f"{D}/birth-years.json")).items() if v}
season, generated = junior["season"], junior["generatedAt"][:10]


def in_group(rows, born_from):
    """The ranked players of a list (best first) born in born_from or later"""
    return [p for p in rows if p["rank"] is not None and births.get(p["id"], 0) >= born_from]


def top(rows, junior_rows, born_from, value):
    """The first TOP of a ranking in the age group, ranked again within it, with their rank there from junior matches only"""
    junior_rank = {p["id"]: n for n, p in enumerate(in_group(junior_rows, born_from), 1)}
    return [
        {"rank": n, "juniorOnlyRank": junior_rank.get(p["id"]), "overallRank": p["rank"], "id": p["id"], "name": p["name"], "club": (p["club"] or "").strip(),
         "born": births[p["id"]], **value(p), "matches": p["matches"], "lastPlayed": p["lastPlayed"]}
        for n, p in enumerate(in_group(rows, born_from)[:TOP], 1)
    ]


groups = {}
for age in AGES:
    born_from = season - (age - 1)
    g = {"bornFrom": born_from, "lists": {}}
    # Combined first, then each discipline
    for key, label, gender in (("combinedBoys", "Combined, boys", "M"), ("combinedGirls", "Combined, girls", "K")):
        g["lists"][key] = {"label": label, "measure": "score", "players": top(combined["senior"][gender], combined["junior"][gender], born_from, lambda p: {"score": p["score"]})}
    for key, label, pool, gender in LISTS:
        rows, junior_rows = ([p for p in l if gender is None or p["gender"] == gender] for l in (ratings[pool], junior["pools"][pool]))
        g["lists"][key] = {"label": label, "measure": "rating", "players": top(rows, junior_rows, born_from, lambda p: {"rating": p["rating"]})}
    groups[f"U{age}"] = g

about = {
    "title": "Top 20 juniors by age group (U17, U15, U13)",
    "dataFrom": generated,
    "season": f"{season}/{str(season + 1)[2:]}",
    "measure": "The rankings, rated from all matches, senior and junior (as on /rankings), filtered by birth year and ranked again within each age group: per discipline by rating, and by combined score (average standard score in singles, doubles and mixed doubles, as on /rankings/combined).",
    "notes": [
        f"Age groups by birth year, for the {season}/{str(season + 1)[2:]} season: " + ", ".join(f"U{a} born {season - (a - 1)} or later" for a in AGES) + ". Each group includes the younger ones.",
        "Only active players with a known birth year, as in the rankings. Norway # is their rank in the whole list, adults included.",
        "Jr-only # is their rank in the same age group from junior matches only (the junior rankings, /rankings/junior); - if not ranked there (they played no junior matches lately).",
        "Combined score is against the whole field, adults included (each discipline's mean and standard deviation), not the age group's own.",
        "Mostly children: not published.",
    ],
}
json.dump({**about, "ageGroups": groups}, open(os.path.join(HERE, "index.json"), "w"), ensure_ascii=False, indent=1)

lines = [about["title"].upper(), "=" * len(about["title"]), "", f"Data from: {generated} (elodrop pipeline, local run), season {about['season']}", "", "How it's measured:", "  " + about["measure"], "", "Notes:"]
lines += [f"  - {n}" for n in about["notes"]]
lines += ["", "Regenerate: python3 index.py (after a local pipeline run); index.json has the same lists.", ""]
everyone = [p for g in groups.values() for l in g["lists"].values() for p in l["players"]]
name_w = max(len(p["name"]) for p in everyone)
club_w = max(len(p["club"]) for p in everyone)
for age, g in groups.items():
    title = f"{age} (born {g['bornFrom']} or later)"
    lines += [title, "-" * len(title)]
    for l in g["lists"].values():
        head = "Rating" if l["measure"] == "rating" else "Score"
        lines.append(f"  {l['label']}")
        lines.append(f"    {'#':<2}  {'Name':<{name_w}}  {'Club':<{club_w}}  {'Born':<4}  {head:>6}  {'Norway #':>8}  {'Jr-only #':>9}  {'Matches':>7}")
        for p in l["players"]:
            value = f"{p['rating']:>6.0f}" if l["measure"] == "rating" else f"{p['score']:>+6.2f}"
            lines.append(f"    {p['rank']:<2}  {p['name']:<{name_w}}  {p['club']:<{club_w}}  {p['born']:<4}  {value}  {p['overallRank']:>8}  {p['juniorOnlyRank'] or '-':>9}  {p['matches']:>7}")
        if not l["players"]:
            lines.append("    (nobody)")
        lines.append("")
open(os.path.join(HERE, "index.txt"), "w").write("\n".join(lines))


# index.xlsx, written with the standard library (an .xlsx is a zip of XML files), so the script needs nothing installed.
# Laid out as Excel writes it (shared strings, document properties, a Normal style, sheet views, links as relationships):
# a leaner file (inline strings, no properties) didn't open in Google Sheets on a phone.
SITE = "https://elodrop.no"
MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PKG = "http://schemas.openxmlformats.org/package/2006/relationships"
XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
# Cell styles (cellXfs in STYLES below)
NORMAL, BOLD, TITLE, HEADER, SCORE, LINK, HEADING, WRAP = range(8)
STYLES = XML + f"""<styleSheet xmlns="{MAIN}">
<numFmts count="1"><numFmt numFmtId="164" formatCode="+0.00;-0.00;0.00"/></numFmts>
<fonts count="5">
<font><sz val="10"/><name val="Arial"/><family val="2"/></font>
<font><b/><sz val="10"/><name val="Arial"/><family val="2"/></font>
<font><b/><sz val="14"/><name val="Arial"/><family val="2"/></font>
<font><u/><sz val="10"/><color rgb="FF0563C1"/><name val="Arial"/><family val="2"/></font>
<font><b/><sz val="12"/><name val="Arial"/><family val="2"/></font>
</fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFE7ECF2"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>
<border><left/><right/><top/><bottom style="thin"><color rgb="FF8A99AD"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="8">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
<dxfs count="0"/><tableStyles count="0"/>
</styleSheet>"""


class Workbook:
    """Sheets of rows of (value, style): a number, text, None, or ("link", url, text) for a link that shows text"""

    def __init__(self):
        self.strings, self.index, self.sheets = [], {}, []

    def string(self, text):
        if text not in self.index:
            self.index[text] = len(self.strings)
            self.strings.append(text)
        return self.index[text]

    def add_sheet(self, name, rows, widths):
        links, cells_xml = [], []
        last_col = 0
        for r, row in enumerate(rows, 1):
            cells = []
            for c, (value, style) in enumerate(row):
                ref = f"{chr(65 + c)}{r}"
                last_col = max(last_col, c)
                if value is None:
                    cells.append(f'<c r="{ref}" s="{style}"/>')
                elif isinstance(value, tuple):
                    links.append((ref, value[1]))
                    cells.append(f'<c r="{ref}" s="{LINK}" t="s"><v>{self.string(value[2])}</v></c>')
                elif isinstance(value, (int, float)):
                    cells.append(f'<c r="{ref}" s="{style}"><v>{value}</v></c>')
                else:
                    cells.append(f'<c r="{ref}" s="{style}" t="s"><v>{self.string(value)}</v></c>')
            # spans: the row's first and last column (optional, but Excel always writes them)
            spans = f' spans="1:{len(row)}"' if row else ""
            cells_xml.append(f'<row r="{r}"{spans}>' + "".join(cells) + "</row>")
        dim = f"A1:{chr(65 + last_col)}{len(rows)}"
        view = '<sheetViews><sheetView workbookViewId="0"' + (' tabSelected="1"' if not self.sheets else "") + "/></sheetViews>"
        cols = "".join(f'<col min="{i}" max="{i}" width="{w}" customWidth="1"/>' for i, w in enumerate(widths, 1))
        hyperlinks = ("<hyperlinks>" + "".join(f'<hyperlink ref="{ref}" r:id="rId{i}"/>' for i, (ref, _) in enumerate(links, 1)) + "</hyperlinks>") if links else ""
        xml = (XML + f'<worksheet xmlns="{MAIN}" xmlns:r="{REL}"><dimension ref="{dim}"/>{view}<sheetFormatPr defaultRowHeight="13.2"/>'
               f'<cols>{cols}</cols><sheetData>{"".join(cells_xml)}</sheetData>{hyperlinks}'
               '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/></worksheet>')
        self.sheets.append((name, xml, links))

    def save(self, path, title):
        n = len(self.sheets)
        types = ([("/xl/workbook.xml", "spreadsheetml.sheet.main"), ("/xl/styles.xml", "spreadsheetml.styles"), ("/xl/sharedStrings.xml", "spreadsheetml.sharedStrings")]
                 + [(f"/xl/worksheets/sheet{i}.xml", "spreadsheetml.worksheet") for i in range(1, n + 1)] + [("/docProps/app.xml", "extended-properties")])
        with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("[Content_Types].xml", XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                       '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                       '<Default Extension="xml" ContentType="application/xml"/>'
                       + "".join(f'<Override PartName="{part}" ContentType="application/vnd.openxmlformats-officedocument.{t}+xml"/>' for part, t in types)
                       + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>')
            z.writestr("_rels/.rels", XML + f'<Relationships xmlns="{PKG}">'
                       f'<Relationship Id="rId1" Type="{REL}/officeDocument" Target="xl/workbook.xml"/>'
                       f'<Relationship Id="rId2" Type="{PKG}/metadata/core-properties" Target="docProps/core.xml"/>'
                       f'<Relationship Id="rId3" Type="{REL}/extended-properties" Target="docProps/app.xml"/></Relationships>')
            z.writestr("docProps/core.xml", XML + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" '
                       'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
                       f'<dc:title>{escape(title)}</dc:title><dc:creator>elodrop</dc:creator>'
                       f'<dcterms:created xsi:type="dcterms:W3CDTF">{generated}T00:00:00Z</dcterms:created>'
                       f'<dcterms:modified xsi:type="dcterms:W3CDTF">{generated}T00:00:00Z</dcterms:modified></cp:coreProperties>')
            z.writestr("docProps/app.xml", XML + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">'
                       "<Application>Microsoft Excel</Application></Properties>")
            z.writestr("xl/workbook.xml", XML + f'<workbook xmlns="{MAIN}" xmlns:r="{REL}"><workbookPr/>'
                       '<bookViews><workbookView activeTab="0"/></bookViews><sheets>'
                       + "".join(f'<sheet name="{escape(name)}" sheetId="{i}" r:id="rId{i}"/>' for i, (name, _, _) in enumerate(self.sheets, 1))
                       + "</sheets></workbook>")
            z.writestr("xl/_rels/workbook.xml.rels", XML + f'<Relationships xmlns="{PKG}">'
                       + "".join(f'<Relationship Id="rId{i}" Type="{REL}/worksheet" Target="worksheets/sheet{i}.xml"/>' for i in range(1, n + 1))
                       + f'<Relationship Id="rId{n + 1}" Type="{REL}/styles" Target="styles.xml"/>'
                       + f'<Relationship Id="rId{n + 2}" Type="{REL}/sharedStrings" Target="sharedStrings.xml"/></Relationships>')
            z.writestr("xl/styles.xml", STYLES)
            z.writestr("xl/sharedStrings.xml", XML + f'<sst xmlns="{MAIN}" count="{len(self.strings)}" uniqueCount="{len(self.strings)}">'
                       + "".join(f'<si><t xml:space="preserve">{escape(t)}</t></si>' for t in self.strings) + "</sst>")
            for i, (_, xml, links) in enumerate(self.sheets, 1):
                z.writestr(f"xl/worksheets/sheet{i}.xml", xml)
                if links:
                    z.writestr(f"xl/worksheets/_rels/sheet{i}.xml.rels", XML + f'<Relationships xmlns="{PKG}">'
                               + "".join(f'<Relationship Id="rId{k}" Type="{REL}/hyperlink" Target="{escape(url)}" TargetMode="External"/>' for k, (_, url) in enumerate(links, 1))
                               + "</Relationships>")


# About: for readers outside the project, so with full links and the columns explained
about_rows = [
    [(about["title"], TITLE)], [],
    [("Data from", BOLD), (f"{generated}, season {about['season']}", NORMAL)],
    [("Source", BOLD), (("link", SITE, "elodrop.no"), NORMAL)], [],
    [("How it's measured", HEADING)],
    [("Ratings come from all matches, senior and junior (as on elodrop.no/rankings). Each list takes the active players of an age group, by birth year, best first, and ranks them again within the group.", WRAP)],
    [("Combined is the average standard score in singles, doubles and mixed doubles (as on elodrop.no/rankings/combined), against the whole field, adults included: 0 is the average ranked player, +1.00 one standard deviation above.", WRAP)],
    [("Age groups for the " + about["season"] + " season: " + ", ".join(f"U{a} born {season - (a - 1)} or later" for a in AGES) + ". Each group includes the younger ones.", WRAP)],
    [("Only active players with a known birth year are listed, as in the rankings. Mixed doubles ranks boys and girls separately.", WRAP)], [],
    [("Columns", HEADING)],
]
about_rows += [[(name, BOLD), (text, NORMAL)] for name, text in (
    ("#", "Rank in the age group"),
    ("Rating / Score", "Elo rating in the discipline, or the combined score"),
    ("Norway #", "Rank in the whole Norwegian ranking, adults included"),
    ("Junior-only #", "Rank in the same age group counting junior matches only (elodrop.no/rankings/junior); empty if not ranked there"),
    ("Matches", "Rated matches, in the discipline (combined: in all three)"),
    ("Last played", "Last rated match"),
    ("Profile", "The player's page on elodrop.no"),
)]
book = Workbook()
book.add_sheet("About", about_rows, [16, 110])
for age, g in groups.items():
    rows = [[(f"{age}: born {g['bornFrom']} or later", TITLE)]]
    for l in g["lists"].values():
        score = l["measure"] == "score"
        rows += [[], [(l["label"], HEADING)],
                 [(h, HEADER) for h in ("#", "Name", "Club", "Born", "Score" if score else "Rating", "Norway #", "Junior-only #", "Matches", "Last played", "Profile")]]
        rows += [[(p["rank"], NORMAL), (p["name"], NORMAL), (p["club"], NORMAL), (p["born"], NORMAL),
                  (p["score"], SCORE) if score else (round(p["rating"]), NORMAL), (p["overallRank"], NORMAL), (p["juniorOnlyRank"], NORMAL),
                  (p["matches"], NORMAL), (p["lastPlayed"], NORMAL), (("link", f"{SITE}/players/{p['id']}", "Profile"), NORMAL)]
                 for p in l["players"]]
    book.add_sheet(age, rows, [5, 34, 26, 7, 9, 10, 13, 9, 12, 9])
book.save(os.path.join(HERE, "index.xlsx"), about["title"])
print(f"Wrote index.json, index.txt and index.xlsx ({', '.join(f'{a}: ' + str(sum(len(l['players']) for l in g['lists'].values())) for a, g in groups.items())})")
