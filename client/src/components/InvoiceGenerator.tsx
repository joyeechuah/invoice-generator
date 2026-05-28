import * as React from "react";

type InvoiceItem = {
  quantity: string;
  description: string;
  unitPrice: string;
};

type FormData = {
  companyAddress: string;
  phone: string;
  email: string;
  to: string;
  date: string;
  invoiceNo: string;
  paymentStatus: string;
  notes: string;
};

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
    phone: "",
    email: "",
    to: "",
    date: "",
    invoiceNo: "INV-001",
    paymentStatus: "Draft",
    notes: "",
  });

  const [items, setItems] = React.useState<InvoiceItem[]>([
    {
      quantity: "",
      description: "",
      unitPrice: "",
    },
  ]);

  // Saved invoices state
  const [savedInvoices, setSavedInvoices] = React.useState<SavedInvoice[]>([]);
  const [currentView, setCurrentView] = React.useState<"form" | "list" | "preview">("form");
  const [previewInvoice, setPreviewInvoice] = React.useState<SavedInvoice | null>(null);

  // Load saved invoices from localStorage on mount
  React.useEffect(() => {
    const saved = localStorage.getItem("seamay_invoices");
    if (saved) {
      setSavedInvoices(JSON.parse(saved));
    }
  }, []);

  function updateItem(index: number, field: keyof InvoiceItem, value: string) {
    const updatedItems = [...items];

    updatedItems[index] = {
      ...updatedItems[index],
      [field]: value,
    };

    setItems(updatedItems);
  }

  function addItem() {
    setItems([
      ...items,
      {
        quantity: "",
        description: "",
        unitPrice: "",
      },
    ]);
  }

  function deleteItem(index: number) {
    const updatedItems = items.filter((_, itemIndex) => itemIndex !== index);

    if (updatedItems.length === 0) {
      setItems([
        {
          quantity: "",
          description: "",
          unitPrice: "",
        },
      ]);
      return;
    }

    setItems(updatedItems);
  }

  function getItemTotal(item: InvoiceItem) {
    const quantity = Number(item.quantity) || 0;
    const unitPrice = Number(item.unitPrice) || 0;

    return quantity * unitPrice;
  }

  const grandTotal = items.reduce((sum, item) => {
    return sum + getItemTotal(item);
  }, 0);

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

    console.log("Invoice saved:", newInvoice);
    alert("Invoice saved successfully.");
    setCurrentView("list");
  }

  // View invoice in preview mode
  function viewInvoice(invoice: SavedInvoice) {
    setPreviewInvoice(invoice);
    setCurrentView("preview");
  }

  // Load invoice into form for editing
  function editInvoice(invoice: SavedInvoice) {
    setFormData(invoice.formData);
    setItems(invoice.items);
    deleteInvoice(invoice.id); // Remove from list so it can be re-saved
    setCurrentView("form");
  }

  // Create a duplicate of an invoice
  function duplicateInvoice(invoice: SavedInvoice) {
    const invoiceNumber = parseInt(invoice.formData.invoiceNo.replace(/\D/g, "") || "0");
    const newInvoiceNo = `INV-${String(invoiceNumber + 1).padStart(3, "0")}`;

    setFormData({
      ...invoice.formData,
      invoiceNo: newInvoiceNo,
      paymentStatus: "Draft",
    });
    setItems(invoice.items);
    setCurrentView("form");
  }

  // Delete invoice from localStorage
  function deleteInvoice(id: string) {
    const updatedInvoices = savedInvoices.filter((inv) => inv.id !== id);
    setSavedInvoices(updatedInvoices);
    localStorage.setItem("seamay_invoices", JSON.stringify(updatedInvoices));
  }

  // Mark invoice as paid
  function markAsPaid(id: string) {
    const updatedInvoices = savedInvoices.map((inv) => {
      if (inv.id === id) {
        return {
          ...inv,
          formData: {
            ...inv.formData,
            paymentStatus: "Paid",
          },
        };
      }
      return inv;
    });
    setSavedInvoices(updatedInvoices);
    localStorage.setItem("seamay_invoices", JSON.stringify(updatedInvoices));
  }

  // Reset form to create new invoice
  function createNewInvoice() {
    setFormData({
      companyAddress: "",
      phone: "",
      email: "",
      to: "",
      date: "",
      invoiceNo: "INV-001",
      paymentStatus: "Draft",
      notes: "",
    });
    setItems([
      {
        quantity: "",
        description: "",
        unitPrice: "",
      },
    ]);
    setCurrentView("form");
  }

  // Print invoice
  function printInvoice() {
    window.print();
  }

  // Invoice List View
  if (currentView === "list") {
    return (
      <div className="min-h-screen bg-white px-6 py-10 text-slate-900">
        <div className="mx-auto max-w-6xl">
          <div className="mb-8 flex items-center justify-between">
            <h1 className="text-2xl font-bold">Saved Invoices</h1>
            <button
              onClick={createNewInvoice}
              className="rounded bg-black px-5 py-3 font-semibold text-white"
            >
              + New Invoice
            </button>
          </div>

          {savedInvoices.length === 0 ? (
            <div className="border border-gray-300 bg-white px-10 py-20 text-center">
              <p className="text-gray-500">No saved invoices yet.</p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-gray-300 bg-white">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-300 bg-gray-50">
                    <th className="px-4 py-3 text-left font-semibold">Invoice No.</th>
                    <th className="px-4 py-3 text-left font-semibold">To</th>
                    <th className="px-4 py-3 text-left font-semibold">Date</th>
                    <th className="px-4 py-3 text-left font-semibold">Total (RM)</th>
                    <th className="px-4 py-3 text-left font-semibold">Status</th>
                    <th className="px-4 py-3 text-left font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {savedInvoices.map((invoice) => (
                    <tr key={invoice.id} className="border-b border-gray-200">
                      <td className="px-4 py-3">{invoice.formData.invoiceNo}</td>
                      <td className="px-4 py-3">{invoice.formData.to || "-"}</td>
                      <td className="px-4 py-3">{invoice.formData.date || "-"}</td>
                      <td className="px-4 py-3">{invoice.grandTotal.toFixed(2)}</td>
                      <td className="px-4 py-3">
                        <span
                          className={
                            invoice.formData.paymentStatus === "Paid"
                              ? "font-semibold"
                              : invoice.formData.paymentStatus === "Unpaid"
                              ? "text-gray-600"
                              : "text-gray-400"
                          }
                        >
                          {invoice.formData.paymentStatus || "Draft"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2">
                          <button
                            onClick={() => viewInvoice(invoice)}
                            className="rounded border border-gray-300 px-3 py-1 text-sm hover:bg-gray-50"
                          >
                            View
                          </button>
                          <button
                            onClick={() => editInvoice(invoice)}
                            className="rounded border border-gray-300 px-3 py-1 text-sm hover:bg-gray-50"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => duplicateInvoice(invoice)}
                            className="rounded border border-gray-300 px-3 py-1 text-sm hover:bg-gray-50"
                          >
                            Duplicate
                          </button>
                          {invoice.formData.paymentStatus !== "Paid" && (
                            <button
                              onClick={() => markAsPaid(invoice.id)}
                              className="rounded border border-gray-300 px-3 py-1 text-sm hover:bg-gray-50"
                            >
                              Mark as Paid
                            </button>
                          )}
                          <button
                            onClick={() => {
                              if (confirm("Delete this invoice?")) {
                                deleteInvoice(invoice.id);
                              }
                            }}
                            className="rounded border border-gray-300 px-3 py-1 text-sm text-red-600 hover:bg-red-50"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Invoice Preview View
  if (currentView === "preview" && previewInvoice) {
    return (
      <div className="min-h-screen bg-white text-slate-900">
        <div className="no-print bg-gray-50 px-6 py-4">
          <div className="mx-auto flex max-w-4xl items-center justify-between">
            <button
              onClick={() => setCurrentView("list")}
              className="rounded border border-gray-300 bg-white px-4 py-2 font-semibold"
            >
              ← Back to List
            </button>
            <button
              onClick={printInvoice}
              className="rounded bg-black px-5 py-3 font-semibold text-white"
            >
              Print / Save PDF
            </button>
          </div>
        </div>

        <div className="mx-auto max-w-4xl px-10 py-12">
          <div className="mb-8 text-center">
            <h1 className="mb-2 text-2xl font-bold">SEA MAY ENTERPRISE</h1>
            {previewInvoice.formData.companyAddress && (
              <p className="text-sm text-gray-600">{previewInvoice.formData.companyAddress}</p>
            )}
            {previewInvoice.formData.phone && (
              <p className="text-sm text-gray-600">Tel: {previewInvoice.formData.phone}</p>
            )}
            {previewInvoice.formData.email && (
              <p className="text-sm text-gray-600">Email: {previewInvoice.formData.email}</p>
            )}
          </div>

          <div className="mb-6 grid grid-cols-2 gap-4 border-b border-gray-300 pb-6">
            <div>
              <p className="mb-1 text-sm font-semibold">To:</p>
              <p>{previewInvoice.formData.to || "-"}</p>
            </div>
            <div className="text-right">
              <p className="mb-1 text-sm font-semibold">Invoice No.:</p>
              <p>{previewInvoice.formData.invoiceNo}</p>
              <p className="mb-1 mt-3 text-sm font-semibold">Date:</p>
              <p>{previewInvoice.formData.date || "-"}</p>
            </div>
          </div>

          <table className="mb-6 w-full border border-gray-300">
            <thead>
              <tr className="border-b border-gray-300">
                <th className="border-r border-gray-300 px-4 py-2 text-left">Quantity</th>
                <th className="border-r border-gray-300 px-4 py-2 text-left">Description</th>
                <th className="border-r border-gray-300 px-4 py-2 text-left">Unit Price (RM)</th>
                <th className="px-4 py-2 text-right">Total (RM)</th>
              </tr>
            </thead>
            <tbody>
              {previewInvoice.items.map((item, index) => {
                const quantity = Number(item.quantity) || 0;
                const unitPrice = Number(item.unitPrice) || 0;
                const total = quantity * unitPrice;

                return (
                  <tr key={index} className="border-b border-gray-300">
                    <td className="border-r border-gray-300 px-4 py-2">{item.quantity}</td>
                    <td className="border-r border-gray-300 px-4 py-2">{item.description}</td>
                    <td className="border-r border-gray-300 px-4 py-2">{unitPrice.toFixed(2)}</td>
                    <td className="px-4 py-2 text-right">{total.toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="mb-8 flex justify-end">
            <div className="w-64 border-t-2 border-black pt-2">
              <p className="text-right text-xl font-bold">
                Grand Total: RM {previewInvoice.grandTotal.toFixed(2)}
              </p>
            </div>
          </div>

          {previewInvoice.formData.notes && (
            <div className="mb-8">
              <p className="mb-2 font-semibold">Notes:</p>
              <p className="text-sm text-gray-700">{previewInvoice.formData.notes}</p>
            </div>
          )}

          <div className="mt-16 border-t border-gray-300 pt-6">
            <p className="mb-4 font-semibold">Chop & Sign</p>
            <div className="mb-2 border-b border-gray-400" style={{ height: "60px" }}></div>
            <p className="font-semibold">SEA MAY ENTERPRISE</p>
            <p className="text-sm text-gray-600">Authorized Signature</p>
          </div>
        </div>
      </div>
    );
  }

  // Invoice Form View
  return (
    <div className="min-h-screen bg-white px-6 py-10 text-slate-900">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 flex gap-3">
          <button
            onClick={() => setCurrentView("list")}
            className="rounded border border-gray-300 bg-white px-5 py-3 font-semibold"
          >
            View Invoices
          </button>
          <button
            type="button"
            onClick={saveInvoice}
            className="rounded bg-black px-5 py-3 font-semibold text-white"
          >
            Save Invoice
          </button>
        </div>

        <div className="border border-gray-300 bg-white px-10 py-12">
          <h1 className="mb-6 text-center text-lg font-medium">
            Invoice Generator
          </h1>

          <div className="mx-auto mb-8 max-w-xl space-y-3">
            <input
              type="text"
              placeholder="Company address (optional)"
              value={formData.companyAddress}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  companyAddress: e.target.value,
                })
              }
              className="w-full rounded-md border border-gray-500 px-4 py-3 text-lg outline-none focus:border-black"
            />

            <input
              type="text"
              placeholder="Phone (optional)"
              value={formData.phone}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  phone: e.target.value,
                })
              }
              className="w-full rounded-md border border-gray-500 px-4 py-3 text-lg outline-none focus:border-black"
            />

            <input
              type="email"
              placeholder="Email (optional)"
              value={formData.email}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  email: e.target.value,
                })
              }
              className="w-full rounded-md border border-gray-500 px-4 py-3 text-lg outline-none focus:border-black"
            />
          </div>

          <hr className="mb-8 border-gray-300" />

          <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <label className="mb-2 block font-semibold">To</label>
              <input
                type="text"
                placeholder="Customer name"
                value={formData.to}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    to: e.target.value,
                  })
                }
                className="w-full rounded-md border border-gray-500 px-4 py-3 text-lg outline-none focus:border-black"
              />
            </div>

            <div>
              <label className="mb-2 block font-semibold">Invoice No.</label>
              <input
                type="text"
                placeholder="INV-001"
                value={formData.invoiceNo}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    invoiceNo: e.target.value,
                  })
                }
                className="w-full rounded-md border border-gray-500 px-4 py-3 text-lg outline-none focus:border-black"
              />
            </div>

            <div>
              <label className="mb-2 block font-semibold">Date</label>
              <input
                type="date"
                value={formData.date}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    date: e.target.value,
                  })
                }
                className="w-full rounded-md border border-gray-500 px-4 py-3 text-lg outline-none focus:border-black"
              />
            </div>

            <div>
              <label className="mb-2 block font-semibold">Payment Status</label>
              <select
                value={formData.paymentStatus}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    paymentStatus: e.target.value,
                  })
                }
                className="w-full rounded-md border border-gray-500 px-4 py-3 text-lg outline-none focus:border-black"
              >
                <option value="">Select status</option>
                <option value="Unpaid">Unpaid</option>
                <option value="Paid">Paid</option>
                <option value="Partial">Partial</option>
              </select>
            </div>
          </div>

          <div className="mb-8 overflow-x-auto">
            <table className="w-full border border-gray-300">
              <thead>
                <tr className="bg-gray-100 text-left">
                  <th className="border border-gray-300 px-3 py-3">
                    Quantity
                  </th>
                  <th className="border border-gray-300 px-3 py-3">
                    Description
                  </th>
                  <th className="border border-gray-300 px-3 py-3">
                    Unit Price (RM)
                  </th>
                  <th className="border border-gray-300 px-3 py-3">
                    Total (RM)
                  </th>
                  <th className="border border-gray-300 px-3 py-3"></th>
                </tr>
              </thead>

              <tbody>
                {items.map((item, index) => (
                  <tr key={index}>
                    <td className="border border-gray-300 px-3 py-3">
                      <input
                        type="number"
                        min="0"
                        value={item.quantity}
                        onChange={(e) =>
                          updateItem(index, "quantity", e.target.value)
                        }
                        className="w-full rounded-md border border-gray-500 px-3 py-2 outline-none focus:border-black"
                      />
                    </td>

                    <td className="border border-gray-300 px-3 py-3">
                      <input
                        type="text"
                        placeholder="Item description"
                        value={item.description}
                        onChange={(e) =>
                          updateItem(index, "description", e.target.value)
                        }
                        className="w-full rounded-md border border-gray-500 px-3 py-2 outline-none focus:border-black"
                      />
                    </td>

                    <td className="border border-gray-300 px-3 py-3">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.unitPrice}
                        onChange={(e) =>
                          updateItem(index, "unitPrice", e.target.value)
                        }
                        className="w-full rounded-md border border-gray-500 px-3 py-2 outline-none focus:border-black"
                      />
                    </td>

                    <td className="border border-gray-300 px-3 py-3">
                      RM {getItemTotal(item).toFixed(2)}
                    </td>

                    <td className="border border-gray-300 px-3 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => deleteItem(index)}
                        className="px-3 py-1 text-xl text-gray-500 hover:text-black"
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <button
              type="button"
              onClick={addItem}
              className="mt-4 rounded bg-black px-5 py-3 font-semibold text-white"
            >
              + Add Item
            </button>
          </div>

          <div className="mb-10 flex justify-end">
            <div className="w-full max-w-sm border-t-2 border-slate-900 pt-4 text-right">
              <p className="text-xl font-bold">
                Grand Total: RM {grandTotal.toFixed(2)}
              </p>
            </div>
          </div>

          <div>
            <label className="mb-2 block font-semibold">Notes (optional)</label>
            <textarea
              placeholder="Additional notes..."
              value={formData.notes}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  notes: e.target.value,
                })
              }
              className="min-h-28 w-full rounded-md border border-gray-300 px-4 py-3 text-lg outline-none focus:border-black"
            />
          </div>
        </div>
      </div>
    </div>
  );
}