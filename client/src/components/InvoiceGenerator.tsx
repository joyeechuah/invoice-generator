import * as React from "react";

// Invoice item structure
type InvoiceItem = {
  quantity: string;
  description: string;
  unitPrice: string;
};

// Form data structure
type FormData = {
  companyAddress: string;
  to: string;
  date: string;
  invoiceNo: string;
  notes: string;
};

// Saved invoice structure
type SavedInvoice = {
  id: string;
  formData: FormData;
  items: InvoiceItem[];
  grandTotal: number;
  savedAt: string;
};

export function InvoiceGenerator() {
  // Form state
  const [formData, setFormData] = React.useState<FormData>({
    companyAddress: "",
    to: "",
    date: "",
    invoiceNo: "INV-001",
    notes: "",
  });

  // Invoice items
  const [items, setItems] = React.useState<InvoiceItem[]>([
    { quantity: "", description: "", unitPrice: "" },
  ]);

  // Saved invoices from localStorage
  const [savedInvoices, setSavedInvoices] = React.useState<SavedInvoice[]>([]);

  // Load saved invoices from localStorage on mount
  React.useEffect(() => {
    const saved = localStorage.getItem("seamay_invoices");
    if (saved) {
      setSavedInvoices(JSON.parse(saved));
    }
  }, []);

  // Update a specific item field
  function updateItem(index: number, field: keyof InvoiceItem, value: string) {
    const updatedItems = [...items];
    updatedItems[index] = {
      ...updatedItems[index],
      [field]: value,
    };
    setItems(updatedItems);
  }

  // Add a new item row
  function addItem() {
    setItems([...items, { quantity: "", description: "", unitPrice: "" }]);
  }

  // Delete an item row
  function deleteItem(index: number) {
    const updatedItems = items.filter((_, i) => i !== index);
    if (updatedItems.length === 0) {
      setItems([{ quantity: "", description: "", unitPrice: "" }]);
    } else {
      setItems(updatedItems);
    }
  }

  // Calculate total for a single item
  function getItemTotal(item: InvoiceItem) {
    const quantity = Number(item.quantity) || 0;
    const unitPrice = Number(item.unitPrice) || 0;
    return quantity * unitPrice;
  }

  // Calculate grand total
  const grandTotal = items.reduce((sum, item) => sum + getItemTotal(item), 0);

  // Save invoice to localStorage
  function saveInvoice() {
    const newInvoice: SavedInvoice = {
      id: Date.now().toString(),
      formData,
      items,
      grandTotal,
      savedAt: new Date().toISOString(),
    };

    const updatedInvoices = [...savedInvoices, newInvoice];
    setSavedInvoices(updatedInvoices);
    localStorage.setItem("seamay_invoices", JSON.stringify(updatedInvoices));

    alert("Invoice saved successfully!");
    console.log("Invoice saved:", newInvoice);
  }

  // Print invoice using browser print
  function printInvoice() {
    window.print();
  }

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Top navigation bar - hidden when printing */}
      <div className="no-print border-b border-gray-300 bg-white px-6 py-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <h1 className="text-xl font-bold">SEA MAY ENTERPRISE Invoice Generator</h1>
          <div className="flex gap-3">
            <button
              onClick={saveInvoice}
              className="rounded border border-gray-300 bg-white px-4 py-2 font-medium hover:bg-gray-50"
            >
              Save Invoice
            </button>
            <button
              onClick={printInvoice}
              className="rounded bg-black px-5 py-2 font-medium text-white hover:bg-gray-800"
            >
              Print / Save PDF
            </button>
          </div>
        </div>
      </div>

      {/* Main content: Two columns on desktop, stacked on mobile */}
      <div className="mx-auto max-w-7xl px-6 py-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          
          {/* LEFT COLUMN: Invoice Form */}
          <div className="no-print">
            <div className="rounded-lg border border-gray-300 bg-white p-6 shadow-sm">
              <h2 className="mb-6 text-lg font-semibold">Invoice Details</h2>

              {/* Company Address */}
              <div className="mb-4">
                <label className="mb-1 block text-sm font-medium">Company Address</label>
                <input
                  type="text"
                  placeholder="Enter company address"
                  value={formData.companyAddress}
                  onChange={(e) => setFormData({ ...formData, companyAddress: e.target.value })}
                  className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-black focus:outline-none"
                />
              </div>

              {/* Client Name */}
              <div className="mb-4">
                <label className="mb-1 block text-sm font-medium">To (Client Name)</label>
                <input
                  type="text"
                  placeholder="Enter client name"
                  value={formData.to}
                  onChange={(e) => setFormData({ ...formData, to: e.target.value })}
                  className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-black focus:outline-none"
                />
              </div>

              {/* Invoice Number and Date */}
              <div className="mb-4 grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-sm font-medium">Invoice No.</label>
                  <input
                    type="text"
                    placeholder="INV-001"
                    value={formData.invoiceNo}
                    onChange={(e) => setFormData({ ...formData, invoiceNo: e.target.value })}
                    className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-black focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium">Date</label>
                  <input
                    type="date"
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-black focus:outline-none"
                  />
                </div>
              </div>

              {/* Invoice Items Table */}
              <div className="mb-4">
                <label className="mb-2 block text-sm font-medium">Invoice Items</label>
                <div className="overflow-x-auto">
                  <table className="w-full border border-gray-300 text-sm">
                    <thead>
                      <tr className="bg-gray-50">
                        <th className="border border-gray-300 px-2 py-2 text-left">Qty</th>
                        <th className="border border-gray-300 px-2 py-2 text-left">Description</th>
                        <th className="border border-gray-300 px-2 py-2 text-left">Unit Price</th>
                        <th className="border border-gray-300 px-2 py-2 text-left">Total</th>
                        <th className="border border-gray-300 px-2 py-2"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item, index) => (
                        <tr key={index}>
                          <td className="border border-gray-300 px-2 py-2">
                            <input
                              type="number"
                              min="0"
                              value={item.quantity}
                              onChange={(e) => updateItem(index, "quantity", e.target.value)}
                              className="w-full rounded border border-gray-300 px-2 py-1 text-sm focus:border-black focus:outline-none"
                            />
                          </td>
                          <td className="border border-gray-300 px-2 py-2">
                            <input
                              type="text"
                              placeholder="Item description"
                              value={item.description}
                              onChange={(e) => updateItem(index, "description", e.target.value)}
                              className="w-full rounded border border-gray-300 px-2 py-1 text-sm focus:border-black focus:outline-none"
                            />
                          </td>
                          <td className="border border-gray-300 px-2 py-2">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={item.unitPrice}
                              onChange={(e) => updateItem(index, "unitPrice", e.target.value)}
                              className="w-full rounded border border-gray-300 px-2 py-1 text-sm focus:border-black focus:outline-none"
                            />
                          </td>
                          <td className="border border-gray-300 px-2 py-2 text-right">
                            RM {getItemTotal(item).toFixed(2)}
                          </td>
                          <td className="border border-gray-300 px-2 py-2 text-center">
                            <button
                              onClick={() => deleteItem(index)}
                              className="text-gray-500 hover:text-black"
                            >
                              ×
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <button
                  onClick={addItem}
                  className="mt-2 rounded border border-gray-300 bg-white px-4 py-2 text-sm font-medium hover:bg-gray-50"
                >
                  + Add Item
                </button>
              </div>

              {/* Grand Total */}
              <div className="mb-4 border-t border-gray-300 pt-4">
                <div className="text-right">
                  <span className="text-lg font-bold">Grand Total: RM {grandTotal.toFixed(2)}</span>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="mb-1 block text-sm font-medium">Notes (Optional)</label>
                <textarea
                  placeholder="Enter any additional notes"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-black focus:outline-none"
                  rows={3}
                />
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Invoice Preview (A4 format for printing) */}
          <div className="print-only">
            <div className="invoice-preview rounded-lg border border-gray-300 bg-white p-12 shadow-sm">
              {/* Company Header */}
              <div className="mb-8 flex items-start justify-between">
                <div>
                  <h1 className="text-2xl font-bold">SEA MAY ENTERPRISE</h1>
                  {formData.companyAddress && (
                    <p className="mt-1 text-sm text-gray-600">{formData.companyAddress}</p>
                  )}
                </div>
                <div className="text-right">
                  <h2 className="text-3xl font-bold">INVOICE</h2>
                </div>
              </div>

              {/* Client and Invoice Info */}
              <div className="mb-8 grid grid-cols-2 gap-8 border-b border-gray-300 pb-6">
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase text-gray-500">Bill To</p>
                  <p className="text-sm font-medium">{formData.to || "-"}</p>
                </div>
                <div className="text-right">
                  <div className="mb-3">
                    <p className="text-xs font-semibold uppercase text-gray-500">Invoice No.</p>
                    <p className="text-sm font-medium">{formData.invoiceNo}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase text-gray-500">Date</p>
                    <p className="text-sm font-medium">{formData.date || "-"}</p>
                  </div>
                </div>
              </div>

              {/* Items Table */}
              <table className="mb-6 w-full">
                <thead>
                  <tr className="border-b-2 border-gray-300">
                    <th className="pb-2 text-left text-xs font-semibold uppercase text-gray-500">Quantity</th>
                    <th className="pb-2 text-left text-xs font-semibold uppercase text-gray-500">Description</th>
                    <th className="pb-2 text-right text-xs font-semibold uppercase text-gray-500">Unit Price</th>
                    <th className="pb-2 text-right text-xs font-semibold uppercase text-gray-500">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, index) => {
                    const quantity = Number(item.quantity) || 0;
                    const unitPrice = Number(item.unitPrice) || 0;
                    const total = quantity * unitPrice;

                    return (
                      <tr key={index} className="border-b border-gray-200">
                        <td className="py-3 text-sm">{item.quantity || "-"}</td>
                        <td className="py-3 text-sm">{item.description || "-"}</td>
                        <td className="py-3 text-right text-sm">RM {unitPrice.toFixed(2)}</td>
                        <td className="py-3 text-right text-sm">RM {total.toFixed(2)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Grand Total */}
              <div className="mb-12 flex justify-end">
                <div className="w-64 border-t-2 border-black pt-3">
                  <div className="flex justify-between">
                    <span className="font-semibold">Grand Total:</span>
                    <span className="text-xl font-bold">RM {grandTotal.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Notes */}
              {formData.notes && (
                <div className="mb-12">
                  <p className="mb-2 text-xs font-semibold uppercase text-gray-500">Notes</p>
                  <p className="text-sm text-gray-700">{formData.notes}</p>
                </div>
              )}

              {/* Chop & Sign Section */}
              <div className="mt-20 border-t border-gray-300 pt-6">
                <p className="mb-4 text-sm font-semibold">Chop & Sign</p>
                <div className="mb-2 border-b border-gray-400" style={{ height: "60px" }}></div>
                <p className="text-sm font-semibold">SEA MAY ENTERPRISE</p>
                <p className="text-xs text-gray-600">Authorized Signature</p>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
