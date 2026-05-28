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

export function InvoiceGenerator() {
  const [formData, setFormData] = React.useState<FormData>({
    companyAddress: "",
    phone: "",
    email: "",
    to: "",
    date: "",
    invoiceNo: "INV-001",
    paymentStatus: "",
    notes: "",
  });

  const [items, setItems] = React.useState<InvoiceItem[]>([
    {
      quantity: "",
      description: "",
      unitPrice: "",
    },
  ]);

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

  function saveInvoice() {
    const invoiceData = {
      ...formData,
      items,
      grandTotal,
    };

    console.log("Saved invoice:", invoiceData);
    alert("Invoice saved successfully.");
  }

  return (
    <div className="min-h-screen bg-white px-6 py-10 text-slate-900">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 flex gap-3">
          <button className="rounded bg-black px-5 py-3 font-semibold text-white">
            New Invoice
          </button>
          <button
            type="button"
            onClick={saveInvoice}
            className="rounded border border-gray-200 bg-white px-5 py-3 font-semibold shadow-sm"
          >
            Save Invoice
          </button>
          <button className="rounded bg-black px-5 py-3 font-semibold text-white">
            Preview Mode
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