import * as React from "react";
import { InvoiceGenerator } from "./components/InvoiceGenerator";

// Main app component - renders the invoice generator
function App() {
  return (
    <div className="min-h-screen bg-white">
      <InvoiceGenerator />
    </div>
  );
}

export default App;
