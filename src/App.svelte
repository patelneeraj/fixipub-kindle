<script lang="ts">
  import JSZip from "jszip";
  import { saveAs } from "file-saver";

  let selectedFile: any = $state(null);
  let processing = $state(false);
  let status = $state("");

  function fixCSS(cssContent: any) {
    let fixedCSS = cssContent;

    // Safety check: Keep track of original in case something goes very wrong
    const original = cssContent;

    // Step 1: Fix missing semicolons after property values
    for (let i = 0; i < 5; i++) {
      // Case 1: property: value [newline with spaces] property:
      fixedCSS = fixedCSS?.replace(
        /([a-z-]+:\s*[^;{}]+?)(\s*\n\s+)([a-z-]+\s*:)/gi,
        "$1;$2$3"
      );

      // Case 2: property: value [newline no spaces] property:
      fixedCSS = fixedCSS?.replace(
        /([a-z-]+:\s*[^;{}]+?)(\n)([a-z-]+\s*:)/gi,
        "$1;$2$3"
      );
    }

    // Step 2: Fix rules that are missing closing braces
    // SAFETY: Only if we detect the pattern (avoid false positives)
    const hasMissingBraces = /[\w.-]+\s*\{[^}]*[^;}]\s*\n\s*[\w.-]+\s*\{/.test(
      fixedCSS
    );
    if (hasMissingBraces) {
      fixedCSS = fixedCSS.replace(
        /([\w.-]+\s*\{[^}]*[^;}])(\s*\n\s*)([\w.-]+\s*\{)/g,
        "$1;\n}\n\n$3"
      );
    }

    // Step 3: Remove double/multiple semicolons (safe - only removes extras)
    fixedCSS = fixedCSS.replace(/;{2,}/g, ";");

    // Step 4: Remove standalone semicolons on their own lines (safe)
    fixedCSS = fixedCSS.replace(/^\s*;\s*$/gm, "");

    // Step 5: Add missing semicolons before closing braces
    // SAFETY: Only if actually missing
    fixedCSS = fixedCSS.replace(
      /([a-z0-9%-]+)(\s*\n\s*})/gi,
      function (match: any, prop: string, closing: string) {
        // Check if it already ends with semicolon
        if (prop.trim().endsWith(";")) {
          return match;
        }
        return prop + ";" + closing;
      }
    );

    // Step 6: Balance braces at the end
    let openBraces = (fixedCSS.match(/{/g) || []).length;
    let closeBraces = (fixedCSS.match(/}/g) || []).length;

    // SAFETY: Only add if difference is reasonable (not massively broken)
    if (openBraces > closeBraces && openBraces - closeBraces < 10) {
      let missing = openBraces - closeBraces;
      fixedCSS += "\n" + "}".repeat(missing);
    }

    // Step 7: Apply your formatting fixes (these are safe - worst case no match)

    // Replace text-align: left with justify
    fixedCSS = fixedCSS.replace(/text-align:\s*left/gi, "text-align: justify");

    // Replace all existing margin-bottom values with 0em
    fixedCSS = fixedCSS.replace(
      /margin-bottom:\s*[^;}\n]+/gi,
      "margin-bottom: 0em"
    );

    // Replace all existing margin-top values with 0em
    fixedCSS = fixedCSS.replace(/margin-top:\s*[^;}\n]+/gi, "margin-top: 0em");

    // Step 8: ADD missing margin properties
    // SAFETY: Only target paragraph rules (p.class), not all selectors
    fixedCSS = fixedCSS.replace(
      /(p\.[a-z0-9_-]+\s*\{[^}]*})/gi,
      function (match: any) {
        let rule = match;

        // Add margin-top if missing
        if (!/margin-top/i.test(rule)) {
          rule = rule.replace(/}$/, "margin-top: 0em;\n}");
        }

        // Add margin-bottom if missing
        if (!/margin-bottom/i.test(rule)) {
          rule = rule.replace(/}$/, "margin-bottom: 0em;\n}");
        }

        return rule;
      }
    );

    // Final safety check: Verify result isn't completely broken
    const finalOpenBraces = (fixedCSS.match(/{/g) || []).length;
    const finalCloseBraces = (fixedCSS.match(/}/g) || []).length;
    const bracesDiff = Math.abs(finalOpenBraces - finalCloseBraces);

    // If braces are way off after processing, something went wrong
    if (bracesDiff > 5) {
      console.warn(
        "CSS processing may have introduced errors. Brace mismatch:",
        bracesDiff
      );
      // Could optionally return original here, but let's proceed with warning
    }

    return fixedCSS;
  }

  async function processEpub() {
    if (!selectedFile) return;

    processing = true;
    status = "Processing...";

    try {
      // Load the epub (which is just a zip file)
      const zip = await JSZip.loadAsync(selectedFile);

      // Find all CSS files
      const cssFiles = Object.keys(zip.files).filter(
        (f) => f.endsWith(".css") && !zip.files[f].dir
      );

      status = `Found ${cssFiles.length} CSS file${cssFiles.length !== 1 ? "s" : ""}, fixing...`;

      // Process each CSS file
      for (let cssPath of cssFiles) {
        const cssContent = await zip.file(cssPath)?.async("string");
        const fixedCSS = fixCSS(cssContent);
        zip.file(cssPath, fixedCSS);
      }

      // Generate the modified epub
      status = "Generating fixed epub...";
      const blob = await zip.generateAsync({
        type: "blob",
        mimeType: "application/epub+zip",
      });

      // Download the fixed file
      const originalName = selectedFile.name.replace(".epub", "");
      saveAs(blob, `${originalName}-fixed.epub`);

      status = "Done! Download started.";
      setTimeout(() => {
        status = "";
        selectedFile = null;
      }, 3000);
    } catch (error: any) {
      status = `Error: ${error.message}`;
      console.error(error);
    } finally {
      processing = false;
    }
  }

  function handleFileSelect(event: any) {
    selectedFile = event.target.files[0];
    status = "";
  }
</script>

<div class="container">
  <h1>📚 ePub Fixer</h1>
  <p class="subtitle">
    Fixes text alignment and paragraph spacing in ePub files
  </p>

  <div class="upload-section">
    <input
      type="file"
      accept=".epub"
      onchange={handleFileSelect}
      disabled={processing}
      id="file-input"
    />
    {#if selectedFile}
      <div class="file-info">
        <p>✓ Selected: <strong>{selectedFile.name}</strong></p>
        <p class="file-size">{(selectedFile.size / 1024).toFixed(2)} KB</p>
      </div>

      <button onclick={processEpub} disabled={processing} class="fix-button">
        {processing ? "⏳ Processing..." : "🔧 Fix ePub"}
      </button>
    {/if}
  </div>

  {#if status}
    <div class="status" class:success={status.includes("Done")}>
      {status}
    </div>
  {/if}

  <div class="info">
    <h3>🔍 What this tool does:</h3>
    <ul>
      <li>Fixes CSS syntax errors (missing/stray/extra semicolons)</li>
      <li>
        Changes all <code>text-align: left</code> to
        <code>text-align: justify</code>
      </li>
      <li>Sets all <code>margin-top</code> to <code>0em</code></li>
      <li>Sets all <code>margin-bottom</code> to <code>0em</code></li>
    </ul>
    <p class="privacy-note">
      🔒 All processing happens in your browser - no files are uploaded to any
      server.
    </p>
  </div>
</div>

<style>
  .container {
    height: 100%;
    width: 100%;
    padding: 2rem;
    box-sizing: border-box;
    max-width: 700px;
    margin: 0 auto;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen,
      Ubuntu, Cantarell, sans-serif;
  }

  /* Prevent wide inner elements from causing scrolling */
  * {
    max-width: 100%;
    box-sizing: border-box;
  }

  h1 {
    color: #2c3e50;
    margin-bottom: 0.5rem;
    text-align: center;
  }

  .subtitle {
    text-align: center;
    color: #7f8c8d;
    margin-bottom: 2rem;
  }

  .upload-section {
    margin: 2rem 0;
    padding: 1.5rem;
    border: 2px dashed #bdc3c7;
    border-radius: 12px;
    text-align: center;
    background: #e0e0e0;
    transition: border-color 0.3s;
  }

  .upload-section:hover {
    border-color: #95a5a6;
  }

  input[type="file"] {
    border: 1px solid;
    border-radius: 8px;
    padding: 1rem;
    font-size: 0.95rem;
    width: 100%;
    max-width: 300px;
  }

  .file-info {
    margin: 1rem 0;
    padding: 1rem;
    background: white;
    border-radius: 8px;
    border: 1px solid #e0e0e0;
  }

  .file-info p {
    margin: 0.25rem 0;
  }

  .file-size {
    color: #7f8c8d;
    font-size: 0.9rem;
  }

  .fix-button {
    margin-top: 1rem;
    padding: 0.875rem 2.5rem;
    font-size: 1.05rem;
    font-weight: 600;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
    border: none;
    border-radius: 8px;
    cursor: pointer;
    transition: all 0.3s;
    box-shadow: 0 4px 6px rgba(102, 126, 234, 0.3);
    width: 100%;
    max-width: 250px;
  }

  .fix-button:hover:not(:disabled) {
    transform: translateY(-2px);
    box-shadow: 0 6px 12px rgba(102, 126, 234, 0.4);
  }

  .fix-button:active:not(:disabled) {
    transform: translateY(0);
  }

  .fix-button:disabled {
    background: linear-gradient(135deg, #bdc3c7 0%, #95a5a6 100%);
    cursor: not-allowed;
    box-shadow: none;
  }

  .status {
    padding: 1rem 1.5rem;
    margin: 1.5rem 0;
    background: #e3f2fd;
    border-left: 4px solid #2196f3;
    border-radius: 4px;
    color: #1565c0;
    animation: slideIn 0.3s ease-out;
    word-wrap: break-word;
  }

  .status.success {
    background: #e8f5e9;
    border-left-color: #4caf50;
    color: #2e7d32;
  }

  @keyframes slideIn {
    from {
      opacity: 0;
      transform: translateY(-10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .info {
    margin-top: 3rem;
    padding: 1.5rem;
    background: #f8f9fa;
    border-radius: 8px;
    border: 1px solid #e0e0e0;
    text-align: left;
  }

  .info h3 {
    margin-top: 0;
    color: #2c3e50;
  }

  code {
    background: #fff;
    padding: 0.2rem 0.5rem;
    border-radius: 4px;
    font-family: "Monaco", "Menlo", "Courier New", monospace;
    font-size: 0.9em;
    color: #e74c3c;
    border: 1px solid #ffe0e0;
    word-wrap: break-word;
  }

  ul {
    line-height: 1.8;
    color: #34495e;
  }

  .privacy-note {
    margin-top: 1.5rem;
    padding-top: 1rem;
    border-top: 1px solid #e0e0e0;
    color: #7f8c8d;
    font-size: 0.9rem;
    text-align: center;
  }

  strong {
    color: #2c3e50;
  }

  /* ✅ Mobile fixes */
  @media (max-width: 480px) {
    .container {
      padding: 1rem;
    }

    .upload-section {
      padding: 1rem;
    }

    .fix-button {
      padding: 0.9rem 1rem;
      font-size: 1rem;
    }
  }
</style>
