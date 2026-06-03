import * as React from "react";

type InvoiceItem = {
  item: string;
  quantity: string;
  description: string;
  unitPrice: string;
};

type CompanyProfile = {
  name: string;
  address: string;
  phone: string;
  email: string;
};

type InvoiceData = {
  to: string;
  toAddress: string;
  date: string;
  invoiceNo: string;
  notes: string;
};

type SavedInvoice = {
  id: string;
  invoiceData: InvoiceData;
  items: InvoiceItem[];
  grandTotal: number;
  status: "Draft" | "Unpaid" | "Paid";
  savedAt: string;
};

const printingServices = [
  "Name card printing",
  "Flyer printing",
  "Banner printing",
  "Sticker printing",
  "Booklet printing",
  "Photocopy",
  "Lamination",
  "Binding",
  "Design fee",
];

export function InvoiceGenerator() {
  const [companyProfile, setCompanyProfile] = React.useState<CompanyProfile>({
    name: "",
    address: "",
    phone: "",
    email: "",
  });

  const [invoiceData, setInvoiceData] = React.useState<InvoiceData>({
    to: "",
    toAddress: "",
    date: "",
    invoiceNo: "",
    notes: "",
  });

  const [items, setItems] = React.useState<InvoiceItem[]>([
    { item: "", quantity: "", description: "", unitPrice: "" },
  ]);

  const [savedInvoices, setSavedInvoices] = React.useState<SavedInvoice[]>([]);

  React.useEffect(() => {
    const saved = localStorage.getItem("seamay_invoices");
    if (saved) {
      setSavedInvoices(JSON.parse(saved));
    }

    const savedProfile = localStorage.getItem("seamay_company_profile");
    if (savedProfile) {
      setCompanyProfile(JSON.parse(savedProfile));
    }

    const nextNo = generateNextInvoiceNo();
    setInvoiceData((prev) => ({ ...prev, invoiceNo: nextNo }));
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
    setItems([...items, { item: "", quantity: "", description: "", unitPrice: "" }]);
  }

  function deleteItem(index: number) {
    const updatedItems = items.filter((_, itemIndex) => itemIndex !== index);

    if (updatedItems.length === 0) {
      setItems([{ item: "", quantity: "", description: "", unitPrice: "" }]);
      return;
    }

    setItems(updatedItems);
  }

  function getItemTotal(item: InvoiceItem) {
    const quantity = parseFloat(item.quantity) || 0;
    const unitPrice = parseFloat(item.unitPrice) || 0;
    
    // Prevent negative values
    const validQuantity = Math.max(0, quantity);
    const validPrice = Math.max(0, unitPrice);
    
    return validQuantity * validPrice;
  }

  const grandTotal = items.reduce((sum, item) => {
    return sum + getItemTotal(item);
  }, 0);

  function saveCompanyProfile() {
    localStorage.setItem("seamay_company_profile", JSON.stringify(companyProfile));
    alert("Company profile saved.");
  }

  function saveInvoice() {
    if (!invoiceData.to || !invoiceData.date || !invoiceData.invoiceNo) {
      alert("Please fill in To, Date, and Invoice No. before saving.");
      return;
    }

    const newInvoice: SavedInvoice = {
      id: Date.now().toString(),
      invoiceData,
      items,
      grandTotal,
      status: "Unpaid",
      savedAt: new Date().toISOString(),
    };

    const updatedInvoices = [...savedInvoices, newInvoice];
    setSavedInvoices(updatedInvoices);
    localStorage.setItem("seamay_invoices", JSON.stringify(updatedInvoices));

    alert("Invoice saved successfully.");

    const nextNo = generateNextInvoiceNo();
    setInvoiceData({
      to: "",
      toAddress: "",
      date: "",
      invoiceNo: nextNo,
      notes: "",
    });
    setItems([{ item: "", quantity: "", description: "", unitPrice: "" }]);
  }

  function viewInvoice(invoice: SavedInvoice) {
    setInvoiceData(invoice.invoiceData);
    setItems(invoice.items);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function editInvoice(invoice: SavedInvoice) {
    setInvoiceData(invoice.invoiceData);
    setItems(invoice.items);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function duplicateInvoice(invoice: SavedInvoice) {
    const nextInvoiceNo = generateNextInvoiceNo();
    setInvoiceData({
      ...invoice.invoiceData,
      invoiceNo: nextInvoiceNo,
      date: "",
    });
    setItems(invoice.items);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function deleteInvoice(id: string) {
    if (!confirm("Are you sure you want to delete this invoice?")) {
      return;
    }
    const updatedInvoices = savedInvoices.filter((inv) => inv.id !== id);
    setSavedInvoices(updatedInvoices);
    localStorage.setItem("seamay_invoices", JSON.stringify(updatedInvoices));
  }

  function markAsPaid(id: string) {
    const updatedInvoices = savedInvoices.map((inv) =>
      inv.id === id ? { ...inv, status: "Paid" as const } : inv
    );
    setSavedInvoices(updatedInvoices);
    localStorage.setItem("seamay_invoices", JSON.stringify(updatedInvoices));
  }

  function generateNextInvoiceNo() {
    if (savedInvoices.length === 0) {
      return "INV-001";
    }

    const invoiceNumbers = savedInvoices
      .map((inv) => {
        const match = inv.invoiceData.invoiceNo.match(/(\d+)$/);
        return match ? parseInt(match[1]) : 0;
      })
      .filter((num) => num > 0);

    if (invoiceNumbers.length === 0) {
      return "INV-001";
    }

    const maxNum = Math.max(...invoiceNumbers);
    const nextNum = maxNum + 1;
    return `INV-${nextNum.toString().padStart(3, "0")}`;
  }

  function printInvoice() {
    window.print();
  }

  const inputClass =
    "w-full rounded border-2 border-gray-400 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-500 focus:border-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900";

  const labelClass = "mb-1.5 block text-sm font-bold text-gray-900";

  return (
    <div className="invoice-app min-h-screen bg-gray-100 text-black">
      <div className="no-print border-b-2 border-gray-300 bg-white px-4 py-4 shadow-sm sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-3 sm:flex-row sm:items-center sm:gap-4">
          <h1 className="text-xl font-bold text-gray-900 sm:text-2xl">
            Invoice Generator
          </h1>

          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:gap-3">
            <button
              type="button"
              onClick={saveInvoice}
              className="rounded-lg border-2 border-gray-800 bg-white px-4 py-2.5 text-sm font-bold text-gray-900 hover:bg-gray-50 active:bg-gray-100"
            >
              Save Invoice
            </button>

            <button
              type="button"
              onClick={printInvoice}
              className="rounded-lg bg-gray-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-gray-800 active:bg-gray-700"
            >
              Print / Save PDF
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
          <div className="no-print">
            <div className="rounded-lg border-2 border-gray-300 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="mb-5 text-lg font-bold text-gray-900 sm:mb-6">
                Company Profile
              </h2>

              <div className="mb-4">
                <label className={labelClass}>Company Name</label>
                <input
                  type="text"
                  placeholder="Enter company name"
                  value={companyProfile.name}
                  onChange={(e) =>
                    setCompanyProfile({
                      ...companyProfile,
                      name: e.target.value,
                    })
                  }
                  className={inputClass}
                />
              </div>

              <div className="mb-4">
                <label className={labelClass}>Company Address</label>
                <textarea
                  placeholder="Enter company address"
                  value={companyProfile.address}
                  onChange={(e) =>
                    setCompanyProfile({
                      ...companyProfile,
                      address: e.target.value,
                    })
                  }
                  className={`${inputClass} min-h-20`}
                  rows={2}
                />
              </div>

              <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className={labelClass}>Phone</label>
                  <input
                    type="text"
                    placeholder="Enter phone number"
                    value={companyProfile.phone}
                    onChange={(e) =>
                      setCompanyProfile({
                        ...companyProfile,
                        phone: e.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Email</label>
                  <input
                    type="email"
                    placeholder="Enter email address"
                    value={companyProfile.email}
                    onChange={(e) =>
                      setCompanyProfile({
                        ...companyProfile,
                        email: e.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={saveCompanyProfile}
                className="mb-6 rounded-lg border-2 border-gray-800 bg-white px-4 py-2.5 text-sm font-bold text-gray-900 hover:bg-gray-50 active:bg-gray-100"
              >
                Save Company Profile
              </button>

              <div className="mb-6 border-t-2 border-gray-300 pt-6">
                <h2 className="mb-5 text-lg font-bold text-gray-900 sm:mb-6">
                  Invoice Details
                </h2>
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

              <div className="mb-4">
                <label className={labelClass}>Client Address</label>
                <textarea
                  placeholder="Enter client address"
                  value={invoiceData.toAddress}
                  onChange={(e) =>
                    setInvoiceData({
                      ...invoiceData,
                      toAddress: e.target.value,
                    })
                  }
                  className={`${inputClass} min-h-20`}
                  rows={2}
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
                  <table className="w-full border-collapse border-2 border-gray-400 text-sm text-gray-900">
                    <thead>
                      <tr className="bg-gray-200">
                        <th className="w-[10%] border-2 border-gray-400 px-2 py-2.5 text-left font-bold text-gray-900">
                          Item
                        </th>
                        <th className="border-2 border-gray-400 px-2 py-2.5 text-left font-bold text-gray-900">
                          Description
                        </th>
                        <th className="w-[15%] border-2 border-gray-400 px-2 py-2.5 text-left font-bold text-gray-900">
                          Quantity
                        </th>
                        <th className="w-[15%] border-2 border-gray-400 px-2 py-2.5 text-left font-bold text-gray-900">
                          Unit Price (RM)
                        </th>
                        <th className="w-[15%] border-2 border-gray-400 px-2 py-2.5 text-right font-bold text-gray-900">
                          Total (RM)
                        </th>
                        <th className="border-2 border-gray-400 px-2 py-2.5"></th>
                      </tr>
                    </thead>

                    <tbody>
                      {items.map((item, index) => (
                        <tr key={index} className="bg-white">
                          <td className="w-[10%] border-2 border-gray-400 px-2 py-2">
                            <input
                              type="text"
                              placeholder="Item name"
                              value={item.item}
                              onChange={(e) =>
                                updateItem(index, "item", e.target.value)
                              }
                              className={inputClass}
                            />
                          </td>

                          <td className="border-2 border-gray-400 px-2 py-2">
                            <input
                              type="text"
                              placeholder="Item description"
                              value={item.description}
                              onChange={(e) =>
                                updateItem(index, "description", e.target.value)
                              }
                              className={inputClass}
                              list={`services-${index}`}
                            />
                            <datalist id={`services-${index}`}>
                              {printingServices.map((service) => (
                                <option key={service} value={service} />
                              ))}
                            </datalist>
                          </td>

                          <td className="w-[15%] border-2 border-gray-400 px-2 py-2">
                            <input
                              type="number"
                              min="0"
                              placeholder="0"
                              value={item.quantity}
                              onChange={(e) =>
                                updateItem(index, "quantity", e.target.value)
                              }
                              className={inputClass}
                            />
                          </td>

                          <td className="w-[15%] border-2 border-gray-400 px-2 py-2">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="0.00"
                              value={item.unitPrice}
                              onChange={(e) =>
                                updateItem(index, "unitPrice", e.target.value)
                              }
                              className={inputClass}
                            />
                          </td>

                          <td className="w-[15%] border-2 border-gray-400 px-2 py-2 text-right font-bold text-gray-900">
                            {getItemTotal(item).toFixed(2)}
                          </td>

                          <td className="border-2 border-gray-400 px-2 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => deleteItem(index)}
                              className="text-xl font-bold text-gray-900 hover:text-gray-600"
                              aria-label="Remove item"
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
                  className="mt-3 rounded-lg border-2 border-gray-800 bg-white px-4 py-2.5 text-sm font-bold text-gray-900 hover:bg-gray-50 active:bg-gray-100"
                >
                  + Add Item
                </button>
              </div>

              <div className="mb-4 border-t-2 border-gray-400 pt-4 text-right">
                <span className="text-lg font-bold text-gray-900">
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
            <div className="invoice-preview bg-white p-8 text-black shadow-sm sm:p-10">
              <div className="mb-8 flex flex-col items-start justify-between gap-6 border-b-2 border-gray-400 pb-6 sm:mb-10 sm:flex-row sm:gap-0">
                <div className="w-full sm:w-auto">
                  <h1 className="text-xl font-bold tracking-normal text-gray-900 sm:text-2xl">
                    {companyProfile.name || "COMPANY NAME"}
                  </h1>
                  <div className="mt-2 max-w-sm text-sm leading-6 text-gray-800">
                    {companyProfile.address && (
                      <p className="whitespace-pre-line">{companyProfile.address}</p>
                    )}
                    {companyProfile.phone && <p className="font-medium">Tel: {companyProfile.phone}</p>}
                    {companyProfile.email && <p className="font-medium">Email: {companyProfile.email}</p>}
                    {!companyProfile.address && !companyProfile.phone && !companyProfile.email && (
                      <p className="text-gray-500">Company info</p>
                    )}
                  </div>
                </div>

                <div className="w-full text-left sm:w-auto sm:text-right">
                  <h2 className="text-2xl font-bold tracking-normal text-gray-900 sm:text-3xl">
                    INVOICE
                  </h2>
                  <p className="mt-2 text-sm font-bold text-gray-800">
                    Invoice No: {invoiceData.invoiceNo || "-"}
                  </p>
                  <p className="text-sm font-bold text-gray-800">
                    Date: {invoiceData.date || "-"}
                  </p>
                </div>
              </div>

              <div className="mb-6 sm:mb-8">
                <p className="mb-1 text-sm font-bold uppercase text-gray-900">
                  To:
                </p>
                <p className="min-h-6 text-sm font-bold text-gray-900">
                  {invoiceData.to || "-"}
                </p>
                {invoiceData.toAddress && (
                  <p className="mt-1 whitespace-pre-line text-sm font-medium text-gray-800">
                    {invoiceData.toAddress}
                  </p>
                )}
              </div>

              <div className="mb-6 overflow-x-auto sm:mb-8">
                <table className="w-full border-collapse text-sm text-gray-900">
                  <thead>
                    <tr className="bg-gray-200">
                      <th className="w-[10%] border-2 border-gray-600 px-2 py-2.5 text-left font-bold text-gray-900 sm:px-3">
                        Item
                      </th>
                      <th className="border-2 border-gray-600 px-2 py-2.5 text-left font-bold text-gray-900 sm:px-3">
                        Description
                      </th>
                      <th className="w-[15%] border-2 border-gray-600 px-2 py-2.5 text-left font-bold text-gray-900 sm:px-3">
                        Quantity
                      </th>
                      <th className="w-[15%] border-2 border-gray-600 px-2 py-2.5 text-right font-bold text-gray-900 sm:px-3">
                        Unit Price (RM)
                      </th>
                      <th className="w-[15%] border-2 border-gray-600 px-2 py-2.5 text-right font-bold text-gray-900 sm:px-3">
                        Total (RM)
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {items.map((item, index) => {
                      const unitPrice = parseFloat(item.unitPrice) || 0;
                      const total = getItemTotal(item);

                      return (
                        <tr key={index}>
                          <td className="w-[10%] border-2 border-gray-600 px-2 py-3 font-medium text-gray-900 sm:px-3">
                            {item.item || "-"}
                          </td>
                          <td className="border-2 border-gray-600 px-2 py-3 text-gray-900 sm:px-3">
                            {item.description || "-"}
                          </td>
                          <td className="w-[15%] border-2 border-gray-600 px-2 py-3 font-medium text-gray-900 sm:px-3">
                            {item.quantity || "-"}
                          </td>
                          <td className="w-[15%] border-2 border-gray-600 px-2 py-3 text-right font-medium text-gray-900 sm:px-3">
                            RM {unitPrice.toFixed(2)}
                          </td>
                          <td className="w-[15%] border-2 border-gray-600 px-2 py-3 text-right font-bold text-gray-900 sm:px-3">
                            RM {total.toFixed(2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mb-10 flex justify-end sm:mb-12">
                <div className="w-full border-t-2 border-gray-900 pt-3 sm:w-72">
                  <div className="flex justify-between gap-4 text-gray-900">
                    <span className="text-base font-bold">
                      Grand Total:
                    </span>
                    <span className="text-xl font-bold">
                      RM {grandTotal.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>

              {invoiceData.notes && (
                <div className="mb-10 sm:mb-12">
                  <p className="mb-2 text-sm font-bold uppercase text-gray-900">
                    Notes
                  </p>
                  <p className="whitespace-pre-line text-sm leading-6 text-gray-800">
                    {invoiceData.notes}
                  </p>
                </div>
              )}

              <div className="mt-16 border-t-2 border-gray-400 pt-6 text-gray-900 sm:mt-20">
                <p className="mb-6 text-sm font-bold sm:mb-8">Chop & Sign</p>
                <div className="mb-3 h-16 border-b-2 border-gray-700"></div>
                <p className="text-sm font-bold">{companyProfile.name || "COMPANY NAME"}</p>
                <p className="text-xs font-bold text-gray-800">
                  Authorized Signature
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="no-print mt-6 sm:mt-8">
          <div className="rounded-lg border-2 border-gray-300 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="mb-5 text-lg font-bold text-gray-900 sm:mb-6">
              Saved Invoices
            </h2>

            {savedInvoices.length === 0 ? (
              <p className="text-sm text-gray-700">
                No saved invoices yet. Click "Save Invoice" to save your first
                invoice.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border-2 border-gray-400 text-sm text-gray-900">
                  <thead>
                    <tr className="bg-gray-200">
                      <th className="border-2 border-gray-400 px-3 py-2.5 text-left font-bold text-gray-900">
                        Invoice No.
                      </th>
                      <th className="border-2 border-gray-400 px-3 py-2.5 text-left font-bold text-gray-900">
                        To
                      </th>
                      <th className="border-2 border-gray-400 px-3 py-2.5 text-left font-bold text-gray-900">
                        Date
                      </th>
                      <th className="border-2 border-gray-400 px-3 py-2.5 text-right font-bold text-gray-900">
                        Total (RM)
                      </th>
                      <th className="border-2 border-gray-400 px-3 py-2.5 text-center font-bold text-gray-900">
                        Status
                      </th>
                      <th className="border-2 border-gray-400 px-3 py-2.5 text-center font-bold text-gray-900">
                        Actions
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {savedInvoices.map((invoice) => (
                      <tr key={invoice.id} className="bg-white">
                        <td className="border-2 border-gray-400 px-3 py-2.5 font-bold text-gray-900">
                          {invoice.invoiceData.invoiceNo}
                        </td>
                        <td className="border-2 border-gray-400 px-3 py-2.5 font-medium text-gray-900">
                          {invoice.invoiceData.to || "-"}
                        </td>
                        <td className="border-2 border-gray-400 px-3 py-2.5 font-medium text-gray-900">
                          {invoice.invoiceData.date || "-"}
                        </td>
                         <td className="border-2 border-gray-400 px-3 py-2.5 text-right font-bold text-gray-900">
                           {invoice.grandTotal.toFixed(2)}
                         </td>
                        <td className="border-2 border-gray-400 px-3 py-2.5 text-center">
                          <span
                            className={`inline-block rounded px-2.5 py-1 text-xs font-bold ${
                              invoice.status === "Paid"
                                ? "bg-gray-800 text-white"
                                : invoice.status === "Unpaid"
                                  ? "bg-gray-300 text-gray-900"
                                  : "bg-gray-100 text-gray-900"
                            }`}
                          >
                            {invoice.status}
                          </span>
                        </td>
                        <td className="border-2 border-gray-400 px-3 py-2.5">
                          <div className="flex flex-wrap justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => viewInvoice(invoice)}
                              className="rounded-lg border-2 border-gray-800 bg-white px-2.5 py-1.5 text-xs font-bold text-gray-900 hover:bg-gray-50"
                            >
                              View
                            </button>
                            <button
                              type="button"
                              onClick={() => editInvoice(invoice)}
                              className="rounded-lg border-2 border-gray-800 bg-white px-2.5 py-1.5 text-xs font-bold text-gray-900 hover:bg-gray-50"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => duplicateInvoice(invoice)}
                              className="rounded-lg border-2 border-gray-800 bg-white px-2.5 py-1.5 text-xs font-bold text-gray-900 hover:bg-gray-50"
                            >
                              Duplicate
                            </button>
                            {invoice.status !== "Paid" && (
                              <button
                                type="button"
                                onClick={() => markAsPaid(invoice.id)}
                                className="rounded-lg border-2 border-gray-800 bg-white px-2.5 py-1.5 text-xs font-bold text-gray-900 hover:bg-gray-50"
                              >
                                Mark as Paid
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => deleteInvoice(invoice.id)}
                              className="rounded-lg border-2 border-gray-800 bg-white px-2.5 py-1.5 text-xs font-bold text-gray-900 hover:bg-gray-50"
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
      </div>
    </div>
  );
}