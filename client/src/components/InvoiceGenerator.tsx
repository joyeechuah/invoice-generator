import * as React from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";

// Define the structure of an invoice item
interface InvoiceItem {
  id: string;
  quantity: number;
  description: string;
  unitPrice: number;
}

// Define the structure of an invoice
interface Invoice {
  id: string;
  invoiceNo: string;
  date: string;
  to: string;
  paymentStatus: "Draft" | "Unpaid" | "Paid";
  notes: string;
  items: InvoiceItem[];
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
}

export function InvoiceGenerator() {
  // State to hold all saved invoices
  const [invoices, setInvoices] = React.useState<Invoice[]>([]);
  
  // State for current invoice being edited
  const [currentInvoice, setCurrentInvoice] = React.useState<Invoice>({
    id: "",
    invoiceNo: "",
    date: new Date().toISOString().split("T")[0],
    to: "",
    paymentStatus: "Draft",
    notes: "",
    items: [{ id: "1", quantity: 1, description: "", unitPrice: 0 }],
    companyAddress: "",
    companyPhone: "",
    companyEmail: "",
  });

  // Toggle between edit mode and preview mode
  const [showPreview, setShowPreview] = React.useState(false);

  // Load saved invoices from localStorage when component mounts
  React.useEffect(() => {
    const saved = localStorage.getItem("sea-may-invoices");
    if (saved) {
      try {
        setInvoices(JSON.parse(saved));
      } catch (e) {
        console.log("Error loading invoices:", e);
      }
    }
  }, []);

  // Save invoices to localStorage whenever they change
  React.useEffect(() => {
    if (invoices.length > 0) {
      localStorage.setItem("sea-may-invoices", JSON.stringify(invoices));
    }
  }, [invoices]);

  // Add a new item row to the invoice
  function handleAddItem() {
    const newItem: InvoiceItem = {
      id: Date.now().toString(),
      quantity: 1,
      description: "",
      unitPrice: 0,
    };
    setCurrentInvoice({
      ...currentInvoice,
      items: [...currentInvoice.items, newItem],
    });
  }

  // Delete an item row from the invoice
  function handleDeleteItem(itemId: string) {
    // Prevent deleting the last item
    if (currentInvoice.items.length === 1) {
      return;
    }
    setCurrentInvoice({
      ...currentInvoice,
      items: currentInvoice.items.filter((item) => item.id !== itemId),
    });
  }

  // Update a specific field in an invoice item
  function handleUpdateItem(itemId: string, field: keyof InvoiceItem, value: any) {
    setCurrentInvoice({
      ...currentInvoice,
      items: currentInvoice.items.map((item) =>
        item.id === itemId ? { ...item, [field]: value } : item
      ),
    });
  }

  // Calculate total for a single item
  function calculateItemTotal(item: InvoiceItem): number {
    return item.quantity * item.unitPrice;
  }

  // Calculate grand total for all items
  function calculateGrandTotal(): number {
    return currentInvoice.items.reduce((sum, item) => sum + calculateItemTotal(item), 0);
  }

  // Save the current invoice to the list
  function handleSaveInvoice() {
    // Generate ID if this is a new invoice
    const invoiceToSave = {
      ...currentInvoice,
      id: currentInvoice.id || Date.now().toString(),
    };

    // Update existing or add new invoice
    const existingIndex = invoices.findIndex((inv) => inv.id === invoiceToSave.id);
    let updatedInvoices;
    if (existingIndex >= 0) {
      updatedInvoices = [...invoices];
      updatedInvoices[existingIndex] = invoiceToSave;
    } else {
      updatedInvoices = [...invoices, invoiceToSave];
    }

    setInvoices(updatedInvoices);
    alert("Invoice saved successfully!");
  }

  // Create a new blank invoice
  function handleNewInvoice() {
    setCurrentInvoice({
      id: "",
      invoiceNo: "",
      date: new Date().toISOString().split("T")[0],
      to: "",
      paymentStatus: "Draft",
      notes: "",
      items: [{ id: "1", quantity: 1, description: "", unitPrice: 0 }],
      companyAddress: currentInvoice.companyAddress,
      companyPhone: currentInvoice.companyPhone,
      companyEmail: currentInvoice.companyEmail,
    });
  }

  // Load a saved invoice for editing
  function handleLoadInvoice(invoice: Invoice) {
    setCurrentInvoice({ ...invoice });
    setShowPreview(false);
  }

  // Delete a saved invoice
  function handleDeleteInvoice(invoiceId: string) {
    if (confirm("Are you sure you want to delete this invoice?")) {
      const updatedInvoices = invoices.filter((inv) => inv.id !== invoiceId);
      setInvoices(updatedInvoices);
      localStorage.setItem("sea-may-invoices", JSON.stringify(updatedInvoices));
    }
  }

  // Print the current invoice
  function handlePrint() {
    window.print();
  }

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-8">
      {/* Print styles - hide controls when printing */}
      <style>
        {`
          @media print {
            .no-print {
              display: none !important;
            }
            body {
              background: white;
            }
            .invoice-preview {
              box-shadow: none !important;
              border: none !important;
              margin: 0 !important;
              padding: 20mm !important;
            }
            @page {
              size: A4;
              margin: 0;
            }
            .print-only {
              display: block !important;
            }
          }
          .print-only {
            display: none;
          }
        `}
      </style>

      {/* Header with action buttons */}
      <div className="no-print mb-6 flex flex-wrap gap-2">
        <Button onClick={handleNewInvoice} variant="outline">
          New Invoice
        </Button>
        <Button onClick={handleSaveInvoice}>Save Invoice</Button>
        <Button 
          onClick={() => setShowPreview(!showPreview)} 
          variant={showPreview ? "default" : "outline"}
        >
          {showPreview ? "Edit Mode" : "Preview Mode"}
        </Button>
        {showPreview && (
          <Button onClick={handlePrint} variant="outline">
            Print / Save PDF
          </Button>
        )}
      </div>

      {/* Invoice form or preview */}
      {!showPreview ? (
        // EDIT MODE - Form view
        <div className="invoice-preview border border-gray-300 p-8 mb-8 bg-white">
          {/* Company header */}
          <div className="text-center mb-8 pb-6 border-b border-gray-300">
            <h1 className="text-2xl md:text-3xl font-bold mb-2">SEA MAY ENTERPRISE</h1>
            <p className="text-sm text-gray-600 mb-1">Invoice Generator</p>
            
            {/* Editable company details */}
            <div className="mt-4 max-w-md mx-auto space-y-2">
              <Input
                placeholder="Company address (optional)"
                value={currentInvoice.companyAddress}
                onChange={(e) =>
                  setCurrentInvoice({ ...currentInvoice, companyAddress: e.target.value })
                }
                className="text-sm"
              />
              <Input
                placeholder="Phone (optional)"
                value={currentInvoice.companyPhone}
                onChange={(e) =>
                  setCurrentInvoice({ ...currentInvoice, companyPhone: e.target.value })
                }
                className="text-sm"
              />
              <Input
                placeholder="Email (optional)"
                value={currentInvoice.companyEmail}
                onChange={(e) =>
                  setCurrentInvoice({ ...currentInvoice, companyEmail: e.target.value })
                }
                className="text-sm"
              />
            </div>
          </div>

          {/* Invoice details section */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <div>
              <Label className="text-xs text-gray-600">To</Label>
              <Input
                value={currentInvoice.to}
                onChange={(e) => setCurrentInvoice({ ...currentInvoice, to: e.target.value })}
                placeholder="Customer name"
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs text-gray-600">Invoice No.</Label>
              <Input
                value={currentInvoice.invoiceNo}
                onChange={(e) =>
                  setCurrentInvoice({ ...currentInvoice, invoiceNo: e.target.value })
                }
                placeholder="INV-001"
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs text-gray-600">Date</Label>
              <Input
                type="date"
                value={currentInvoice.date}
                onChange={(e) => setCurrentInvoice({ ...currentInvoice, date: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs text-gray-600">Payment Status</Label>
              <Select
                value={currentInvoice.paymentStatus}
                onValueChange={(value: "Draft" | "Unpaid" | "Paid") =>
                  setCurrentInvoice({ ...currentInvoice, paymentStatus: value })
                }
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Draft">Draft</SelectItem>
                  <SelectItem value="Unpaid">Unpaid</SelectItem>
                  <SelectItem value="Paid">Paid</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Items table */}
          <div className="mb-6">
            <div className="border border-gray-300">
              {/* Table header */}
              <div className="grid grid-cols-12 gap-2 bg-gray-50 p-2 border-b border-gray-300 font-semibold text-sm">
                <div className="col-span-2">Quantity</div>
                <div className="col-span-5">Description</div>
                <div className="col-span-2">Unit Price (RM)</div>
                <div className="col-span-2">Total (RM)</div>
                <div className="col-span-1"></div>
              </div>

              {/* Table rows */}
              {currentInvoice.items.map((item) => (
                <div
                  key={item.id}
                  className="grid grid-cols-12 gap-2 p-2 border-b border-gray-200 last:border-b-0"
                >
                  <div className="col-span-2">
                    <Input
                      type="number"
                      min="1"
                      value={item.quantity}
                      onChange={(e) =>
                        handleUpdateItem(item.id, "quantity", parseInt(e.target.value) || 1)
                      }
                      className="text-sm"
                    />
                  </div>
                  <div className="col-span-5">
                    <Input
                      value={item.description}
                      onChange={(e) => handleUpdateItem(item.id, "description", e.target.value)}
                      placeholder="Item description"
                      className="text-sm"
                    />
                  </div>
                  <div className="col-span-2">
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.unitPrice}
                      onChange={(e) =>
                        handleUpdateItem(item.id, "unitPrice", parseFloat(e.target.value) || 0)
                      }
                      className="text-sm"
                    />
                  </div>
                  <div className="col-span-2 flex items-center text-sm">
                    {calculateItemTotal(item).toFixed(2)}
                  </div>
                  <div className="col-span-1 flex items-center">
                    <Button
                      onClick={() => handleDeleteItem(item.id)}
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0 text-gray-500 hover:text-red-600"
                      disabled={currentInvoice.items.length === 1}
                    >
                      ×
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            {/* Add item button */}
            <Button
              onClick={handleAddItem}
              variant="outline"
              size="sm"
              className="mt-2"
            >
              + Add Item
            </Button>
          </div>

          {/* Grand total */}
          <div className="flex justify-end mb-6">
            <div className="w-full md:w-64 border-t-2 border-gray-800 pt-2">
              <div className="flex justify-between text-lg font-bold">
                <span>Grand Total (RM)</span>
                <span>{calculateGrandTotal().toFixed(2)}</span>
              </div>
            </div>
          </div>

          {/* Notes section */}
          <div>
            <Label className="text-xs text-gray-600">Notes (optional)</Label>
            <textarea
              value={currentInvoice.notes}
              onChange={(e) => setCurrentInvoice({ ...currentInvoice, notes: e.target.value })}
              placeholder="Additional notes..."
              className="w-full mt-1 p-2 border border-gray-300 rounded text-sm min-h-20"
            />
          </div>
        </div>
      ) : (
        // PREVIEW MODE - Print-ready invoice
        <div className="invoice-preview border border-gray-300 p-8 mb-8 bg-white">
          {/* Company header */}
          <div className="text-center mb-8 pb-4 border-b-2 border-gray-800">
            <h1 className="text-3xl font-bold mb-2">SEA MAY ENTERPRISE</h1>
            <div className="text-sm text-gray-700 space-y-0.5">
              {currentInvoice.companyAddress && <div>{currentInvoice.companyAddress}</div>}
              {currentInvoice.companyPhone && <div>Tel: {currentInvoice.companyPhone}</div>}
              {currentInvoice.companyEmail && <div>Email: {currentInvoice.companyEmail}</div>}
            </div>
          </div>

          {/* Invoice details */}
          <div className="grid grid-cols-2 gap-8 mb-6 text-sm">
            <div>
              <div className="mb-4">
                <div className="font-semibold text-gray-600 mb-1">To:</div>
                <div className="text-base">{currentInvoice.to || "—"}</div>
              </div>
            </div>
            <div className="text-right">
              <div className="mb-2">
                <span className="font-semibold text-gray-600">Date: </span>
                <span>{currentInvoice.date}</span>
              </div>
              <div className="mb-2">
                <span className="font-semibold text-gray-600">Invoice No: </span>
                <span>{currentInvoice.invoiceNo || "—"}</span>
              </div>
            </div>
          </div>

          {/* Items table */}
          <div className="mb-8">
            <table className="w-full border-collapse border border-gray-300">
              <thead>
                <tr className="bg-gray-100">
                  <th className="border border-gray-300 p-2 text-left text-sm font-semibold">Quantity</th>
                  <th className="border border-gray-300 p-2 text-left text-sm font-semibold">Description</th>
                  <th className="border border-gray-300 p-2 text-right text-sm font-semibold">Unit Price (RM)</th>
                  <th className="border border-gray-300 p-2 text-right text-sm font-semibold">Total (RM)</th>
                </tr>
              </thead>
              <tbody>
                {currentInvoice.items.map((item) => (
                  <tr key={item.id}>
                    <td className="border border-gray-300 p-2 text-sm">{item.quantity}</td>
                    <td className="border border-gray-300 p-2 text-sm">{item.description || "—"}</td>
                    <td className="border border-gray-300 p-2 text-right text-sm">{item.unitPrice.toFixed(2)}</td>
                    <td className="border border-gray-300 p-2 text-right text-sm">{calculateItemTotal(item).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Grand Total */}
          <div className="flex justify-end mb-8">
            <div className="w-64 border-t-2 border-gray-800 pt-2">
              <div className="flex justify-between text-lg font-bold">
                <span>Grand Total (RM)</span>
                <span>{calculateGrandTotal().toFixed(2)}</span>
              </div>
            </div>
          </div>

          {/* Notes section */}
          {currentInvoice.notes && (
            <div className="mb-8">
              <div className="font-semibold text-gray-600 mb-2 text-sm">Notes:</div>
              <div className="text-sm whitespace-pre-wrap">{currentInvoice.notes}</div>
            </div>
          )}

          {/* Chop & Sign section */}
          <div className="mt-12 pt-8">
            <div className="flex justify-end">
              <div className="w-64">
                <div className="text-sm font-semibold text-gray-600 mb-6">Chop & Sign</div>
                <div className="border-b-2 border-gray-800 mb-2 h-16"></div>
                <div className="text-center">
                  <div className="font-semibold">SEA MAY ENTERPRISE</div>
                  <div className="text-xs text-gray-600 mt-1">Authorized Signature</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Saved invoices list */}
      {invoices.length > 0 && (
        <div className="no-print border border-gray-300 p-4 bg-gray-50">
          <h2 className="text-lg font-bold mb-4">Saved Invoices</h2>
          <div className="space-y-2">
            {invoices.map((invoice) => (
              <div
                key={invoice.id}
                className="flex flex-wrap gap-2 items-center justify-between bg-white p-3 border border-gray-200 rounded"
              >
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm">
                    {invoice.invoiceNo || "No invoice number"}
                  </div>
                  <div className="text-xs text-gray-600">
                    {invoice.to} • {invoice.date} • {invoice.paymentStatus}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    onClick={() => handleLoadInvoice(invoice)}
                    variant="outline"
                    size="sm"
                  >
                    Load
                  </Button>
                  <Button
                    onClick={() => handleDeleteInvoice(invoice.id)}
                    variant="outline"
                    size="sm"
                    className="text-red-600 hover:text-red-700"
                  >
                    Delete
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
