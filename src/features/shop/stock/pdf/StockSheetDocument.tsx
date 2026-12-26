import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { PDF_FONT_FAMILY } from "@/features/shop/pdf/pdfFonts";
import type { StockSheet } from "@/services/shop/stock.service";
import { orientSheet, type SheetLayout } from "../orientation";

/**
 * The "Lens Stock Detail List" as it is printed in the shop: company header,
 * product name, then SPH down the side, CYL across the top, every cell ruled,
 * and a total under each column.
 *
 * Plain black rules, no colour: it goes to a black-and-white printer as often
 * as it goes to WhatsApp. The header row repeats on every page, so a long
 * range still reads when it runs onto a second sheet.
 */

export interface StockSheetPdfModel {
  companyName: string;
  addressLine: string;
  productName: string;
  printedAt: string;
  unit: string;
  sheets: StockSheet[];
  layout: SheetLayout;
}

const INK = "#111111";
const RULE = "#333333";

const styles = StyleSheet.create({
  page: {
    paddingTop: 20,
    paddingBottom: 28,
    paddingHorizontal: 22,
    fontSize: 8,
    fontFamily: PDF_FONT_FAMILY,
    color: INK,
  },
  printedAt: { fontSize: 7, marginBottom: 4 },
  company: {
    fontSize: 16,
    fontFamily: PDF_FONT_FAMILY, fontWeight: "bold",
    textAlign: "center",
  },
  address: {
    fontSize: 11,
    fontFamily: PDF_FONT_FAMILY, fontWeight: "bold",
    textAlign: "center",
    marginTop: 2,
  },
  title: {
    fontSize: 12,
    fontFamily: PDF_FONT_FAMILY, fontWeight: "bold",
    textAlign: "center",
    marginTop: 6,
  },
  product: {
    fontSize: 11,
    fontFamily: PDF_FONT_FAMILY, fontWeight: "bold",
    textAlign: "center",
    marginTop: 3,
    marginBottom: 8,
  },
  table: {
    borderTop: `0.75pt solid ${RULE}`,
    borderLeft: `0.75pt solid ${RULE}`,
  },
  row: { flexDirection: "row" },
  cell: {
    borderRight: `0.75pt solid ${RULE}`,
    borderBottom: `0.75pt solid ${RULE}`,
    paddingVertical: 2.5,
    paddingHorizontal: 3,
  },
  headCell: { fontFamily: PDF_FONT_FAMILY, fontWeight: "bold", textAlign: "center" },
  rowHead: { fontFamily: PDF_FONT_FAMILY, fontWeight: "bold", textAlign: "center" },
  qty: { textAlign: "left" },
  total: { fontFamily: PDF_FONT_FAMILY, fontWeight: "bold" },
  footer: {
    position: "absolute",
    bottom: 12,
    left: 22,
    right: 22,
    fontSize: 7,
    flexDirection: "row",
    justifyContent: "space-between",
  },
});

/**
 * One page run per sheet. A product with both CYL and ADD prints one table per
 * ADD, each on its own page so its repeating header row belongs to it alone.
 */
export function StockSheetDocument({ model }: { model: StockSheetPdfModel }) {
  return (
    <Document title={`Stock — ${model.productName}`} author={model.companyName}>
      {model.sheets.map((sheet, i) => (
        <SheetPages key={sheet.title ?? i} model={model} sheet={sheet} />
      ))}
    </Document>
  );
}

function SheetPages({
  model,
  sheet,
}: {
  model: StockSheetPdfModel;
  sheet: StockSheet;
}) {
  const view = orientSheet(sheet, model.layout);
  const cols = view.across;

  // Fixed percentages so every page of one sheet lines up exactly.
  const firstWidth = cols.length > 12 ? 9 : 12;
  const colWidth = `${(100 - firstWidth) / cols.length}%`;
  const first = `${firstWidth}%`;

  const columnTotal = (across: number | null) =>
    view.down.reduce<number>(
      (sum, down) => sum + (view.cell(down, across)?.qty ?? 0),
      0,
    );
  const grandTotal = cols.reduce<number>(
    (sum, across) => sum + columnTotal(across),
    0,
  );

  return (
    <Page
      size="A4"
      orientation={cols.length > 10 ? "landscape" : "portrait"}
      style={styles.page}
    >
      <Text style={styles.printedAt}>{model.printedAt}</Text>
      <Text style={styles.company}>{model.companyName}</Text>
      <Text style={styles.address}>{model.addressLine}</Text>
      <Text style={styles.title}>Lens Stock Detail List</Text>
      <Text style={styles.product}>
        Product Name : {model.productName}
        {sheet.title ? ` — ${sheet.title}` : ""}
      </Text>

      <View style={styles.table}>
        <View style={styles.row} fixed>
          <Text style={[styles.cell, styles.headCell, { width: first }]}>
            {view.corner}
          </Text>
          {cols.map((across) => (
            <Text
              key={across ?? "none"}
              style={[styles.cell, styles.headCell, { width: colWidth }]}
            >
              {view.acrossLabel(across)}
            </Text>
          ))}
        </View>

        {view.down.map((down) => (
          <View key={down ?? "none"} style={styles.row} wrap={false}>
            <Text style={[styles.cell, styles.rowHead, { width: first }]}>
              {view.downLabel(down)}
            </Text>
            {cols.map((across) => (
              <Text
                key={across ?? "none"}
                style={[styles.cell, styles.qty, { width: colWidth }]}
              >
                {view.cell(down, across)?.qty ?? 0}
              </Text>
            ))}
          </View>
        ))}

        <View style={styles.row} wrap={false}>
          <Text style={[styles.cell, styles.total, { width: first }]}>
            Total
          </Text>
          {cols.map((across) => (
            <Text
              key={across ?? "none"}
              style={[styles.cell, styles.total, { width: colWidth }]}
            >
              {columnTotal(across)}
            </Text>
          ))}
        </View>
      </View>

      <View style={styles.footer} fixed>
        <Text>
          Total on hand{sheet.title ? ` (${sheet.title})` : ""}: {grandTotal}{" "}
          {model.unit}
        </Text>
        <Text
          render={({ pageNumber, totalPages }) =>
            `Page ${pageNumber} of ${totalPages}`
          }
        />
      </View>
    </Page>
  );
}
