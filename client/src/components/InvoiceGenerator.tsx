import * as React from "react";

type InvoiceItem = {
  quantity: string;
  description: string;
  unitPrice: string;
};

type InvoiceData = {
  companyAddress: string;
  to: string;
  date: string;
  invoiceNo: string;
  notes: string;
};

type SavedInvoice = {
  id: string;
  invoiceData: InvoiceData;
  items: InvoiceItem[];
  grandTotal: number;
  savedAt: string;
};

export function InvoiceGenerator() {
  const [invoiceData, setInvoiceData] = React.useState<InvoiceData>({
    companyAddress: "",
    to: "",
    date: "",
    invoiceNo: "INV-001",
    notes: "",
  });

  const [items, setItems] = React.useState<InvoiceItem[]>([
    { quantity: "", description: "", unitPrice: "" },
  ]);

  const [savedInvoices, setSavedInvoices] = React.useState<SavedInvoice[]>([]);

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
    setItems([...items, { quantity: "", description: "", unitPrice: "" }]);
  }

  function deleteItem(index: number) {
    const updatedItems = items.filter((_, itemIndex) => itemIndex !== index);

    if (updatedItems.length === 0) {
      setItems([{ quantity: "", description: "", unitPrice: "" }]);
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

  function saveInvoice() {
    const newInvoice: SavedInvoice = {
      id: Date.now().toString(),
      invoiceData,
      items,
      grandTotal,
      savedAt: new Date().toISOString(),
    };

    const updatedInvoices = [...savedInvoices, newInvoice];
    setSavedInvoices(updatedInvoices);
    localStorage.setItem("seamay_invoices", JSON.stringify(updatedInvoices));

    alert("Invoice saved successfully.");
  }

  function printInvoice() {
    window.print();
  }

  const inputClass =
    "w-full rounded border border-gray-500 bg-white px-3 py-2 text-sm text-black placeholder:text-gray-500 focus:border-black focus:outline-none focus:ring-1 focus:ring-black";

  const labelClass = "mb-1 block text-sm font-semibold text-gray-900";

  return (
    <div className="invoice-app min-h-screen bg-gray-100 text-black">
      <div className="no-print border-b border-gray-300 bg-white px-6 py-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <h1 className="text-xl font-bold text-black">
            SEA MAY ENTERPRISE Invoice Generator
          </h1>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={saveInvoice}
              className="rounded border border-gray-700 bg-white px-4 py-2 font-semibold text-black hover:bg-gray-100"
            >
              Save Invoice
            </button>

            <button
              type="button"
              onClick={printInvoice}
              className="rounded bg-black px-5 py-2 font-semibold text-white hover:bg-gray-800"
            >
              Print / Save PDF
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-6 py-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <div className="no-print">
            <div className="rounded border border-gray-400 bg-white p-6 shadow-sm">
              <h2 className="mb-6 text-lg font-bold text-black">
                Invoice Details
              </h2>

              <div className="mb-4">
                <label className={labelClass}>Company Address</label>
                <input
                  type="text"
                  placeholder="Enter company address"
                  value={invoiceData.companyAddress}
                  onChange={(e) =>
                    setInvoiceData({
                      ...invoiceData,
                      companyAddress: e.target.value,
                    })
                  }
                  className={inputClass}
                />
              </div>

              <div className="mb-4">
                <label className={labelClass}>To (Client Name)</label>
                <input
                  type="text"
                  placeholder="Enter client name"
                  value={invoiceData.to}
                  onChange={(e) =>
                    setInvoiceData({
                      ...invoiceData,
                      to: e.target.value,
                    })
                  }
                  className={inputClass}
                />
              </div>

              <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className={labelClass}>Invoice No.</label>
                  <input
                    type="text"
                    placeholder="INV-001"
                    value={invoiceData.invoiceNo}
                    onChange={(e) =>
                      setInvoiceData({
                        ...invoiceData,
                        invoiceNo: e.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Date</label>
                  <input
                    type="date"
                    value={invoiceData.date}
                    onChange={(e) =>
                      setInvoiceData({
                        ...invoiceData,
                        date: e.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="mb-4">
                <label className={labelClass}>Invoice Items</label>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse border border-gray-500 text-sm text-black">
                    <thead>
                      <tr className="bg-gray-200">
                        <th className="border border-gray-500 px-2 py-2 text-left font-bold text-black">
                          Quantity
                        </th>
                        <th className="border border-gray-500 px-2 py-2 text-left font-bold text-black">
                          Description
                        </th>
                        <th className="border border-gray-500 px-2 py-2 text-left font-bold text-black">
                          Unit Price
                        </th>
                        <th className="border border-gray-500 px-2 py-2 text-right font-bold text-black">
                          Total
                        </th>
                        <th className="border border-gray-500 px-2 py-2"></th>
                      </tr>
                    </thead>

                    <tbody>
                      {items.map((item, index) => (
                        <tr key={index} className="bg-white">
                          <td className="border border-gray-500 px-2 py-2">
                            <input
                              type="number"
                              min="0"
                              value={item.quantity}
                              onChange={(e) =>
                                updateItem(index, "quantity", e.target.value)
                              }
                              className={inputClass}
                            />
                          </td>

                          <td className="border border-gray-500 px-2 py-2">
                            <input
                              type="text"
                              placeholder="Item description"
                              value={item.description}
                              onChange={(e) =>
                                updateItem(index, "description", e.target.value)
                              }
                              className={inputClass}
                            />
                          </td>

                          <td className="border border-gray-500 px-2 py-2">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={item.unitPrice}
                              onChange={(e) =>
                                updateItem(index, "unitPrice", e.target.value)
                              }
                              className={inputClass}
                            />
                          </td>

                          <td className="border border-gray-500 px-2 py-2 text-right font-medium text-black">
                            RM {getItemTotal(item).toFixed(2)}
                          </td>

                          <td className="border border-gray-500 px-2 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => deleteItem(index)}
                              className="font-bold text-black hover:text-gray-700"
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
                  type="button"
                  onClick={addItem}
                  className="mt-3 rounded border border-gray-700 bg-white px-4 py-2 text-sm font-semibold text-black hover:bg-gray-100"
                >
                  + Add Item
                </button>
              </div>

              <div className="mb-4 border-t border-gray-500 pt-4 text-right">
                <span className="text-lg font-bold text-black">
                  Grand Total: RM {grandTotal.toFixed(2)}
                </span>
              </div>

              <div>
                <label className={labelClass}>Notes (Optional)</label>
                <textarea
                  placeholder="Enter any additional notes"
                  value={invoiceData.notes}
                  onChange={(e) =>
                    setInvoiceData({
                      ...invoiceData,
                      notes: e.target.value,
                    })
                  }
                  className={`${inputClass} min-h-24`}
                  rows={3}
                />
              </div>
            </div>
          </div>

          <div>
            <div className="invoice-preview bg-white p-10 text-black shadow-sm">
              <div className="mb-10 flex items-start justify-between border-b border-gray-400 pb-6">
                <div>
                  <h1 className="text-2xl font-bold tracking-normal text-black">
                    SEA MAY ENTERPRISE
                  </h1>
                  <p className="mt-2 max-w-sm whitespace-pre-line text-sm leading-6 text-gray-800">
                    {invoiceData.companyAddress || "Company address"}
                  </p>
                </div>

                <div className="text-right">
                  <h2 className="text-3xl font-bold tracking-normal text-black">
                    INVOICE
                  </h2>
                  <p className="mt-2 text-sm font-semibold text-gray-800">
                    Invoice No: {invoiceData.invoiceNo || "-"}
                  </p>
                  <p className="text-sm font-semibold text-gray-800">
                    Date: {invoiceData.date || "-"}
                  </p>
                </div>
              </div>

              <div className="mb-8">
                <p className="mb-1 text-sm font-bold uppercase text-black">
                  To:
                </p>
                <p className="min-h-6 text-sm font-medium text-gray-900">
                  {invoiceData.to || "-"}
                </p>
              </div>

              <table className="mb-8 w-full border-collapse text-sm text-black">
                <thead>
                  <tr className="bg-gray-200">
                    <th className="border border-gray-600 px-3 py-2 text-left font-bold text-black">
                      Quantity
                    </th>
                    <th className="border border-gray-600 px-3 py-2 text-left font-bold text-black">
                      Description
                    </th>
                    <th className="border border-gray-600 px-3 py-2 text-right font-bold text-black">
                      Unit Price
                    </th>
                    <th className="border border-gray-600 px-3 py-2 text-right font-bold text-black">
                      Total (RM)
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {items.map((item, index) => {
                    const unitPrice = Number(item.unitPrice) || 0;
                    const total = getItemTotal(item);

                    return (
                      <tr key={index}>
                        <td className="border border-gray-600 px-3 py-3 text-black">
                          {item.quantity || "-"}
                        </td>
                        <td className="border border-gray-600 px-3 py-3 text-black">
                          {item.description || "-"}
                        </td>
                        <td className="border border-gray-600 px-3 py-3 text-right text-black">
                          RM {unitPrice.toFixed(2)}
                        </td>
                        <td className="border border-gray-600 px-3 py-3 text-right font-medium text-black">
                          RM {total.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="mb-12 flex justify-end">
                <div className="w-72 border-t-2 border-black pt-3">
                  <div className="flex justify-between gap-4 text-black">
                    <span className="text-base font-bold">
                      Grand Total (RM):
                    </span>
                    <span className="text-xl font-bold">
                      RM {grandTotal.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>

              {invoiceData.notes && (
                <div className="mb-12">
                  <p className="mb-2 text-sm font-bold uppercase text-black">
                    Notes
                  </p>
                  <p className="whitespace-pre-line text-sm leading-6 text-gray-900">
                    {invoiceData.notes}
                  </p>
                </div>
              )}

              <div className="mt-20 border-t border-gray-400 pt-6 text-black">
                <p className="mb-8 text-sm font-bold">Chop & Sign</p>
                <div className="mb-3 h-16 border-b border-gray-700"></div>
                <p className="text-sm font-bold">SEA MAY ENTERPRISE</p>
                <p className="text-xs font-semibold text-gray-800">
                  Authorized Signature
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}