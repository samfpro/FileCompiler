// Global variables
var g_folderPath = "/sdcard/DroidScript/samFPler"; // Default path, will be updated by user input
var g_fileList = []; // Array to hold {path: string, cb: DroidScript CheckBox object}
var g_selectedFiles = {}; // Object to store persistent selection state {filePath: boolean}
var g_lastSelectedPath = ""; // To store the last selected folder path

// Constants
const FILE_TYPES = [".html", ".css", ".js", ".txt"];
const STORAGE_KEY_PATH = "last_folder_path";
const STORAGE_KEY_SELECTION = "last_selection";

// Called when application starts.
function OnStart() {
    // 1. Create the main layout
    lay = app.CreateLayout("linear", "VCenter,FillXY");
    lay.SetBackColor("black");
    
    // 2. Add a text edit for the folder path
    txtPath = app.CreateTextEdit(g_folderPath, 0.9, -1, "SingleLine");
    txtPath.SetHint("Enter folder path (e.g., /sdcard/MyApp)");
    txtPath.SetTextColor("#000000"); // Ensure text edit input is black
    txtPath.SetOnEnter(txtPath_OnEnter);
    lay.AddChild(txtPath);

    // 3. Add a button to trigger file listing
    btnList = app.CreateButton("List Files", 0.3, -1);
    btnList.SetOnTouch(btnList_OnTouch);
    lay.AddChild(btnList);

    // 4. Add a scroll view for the file list
    scroll = app.CreateScroller(0.9, 0.5);
    layScroll = app.CreateLayout("linear", "Left");
    scroll.AddChild(layScroll);
    lay.AddChild(scroll);

    // 5. Add selection control buttons
    layButtons = app.CreateLayout("linear", "Horizontal,Center");
    btnSelectAll = app.CreateButton("Select All", 0.3, -1);
    btnSelectAll.SetOnTouch(btnSelectAll_OnTouch);
    layButtons.AddChild(btnSelectAll);

    btnSelectNone = app.CreateButton("Select None", 0.3, -1);
    btnSelectNone.SetOnTouch(btnSelectNone_OnTouch);
    layButtons.AddChild(btnSelectNone);
    lay.AddChild(layButtons);

    // 6. Add the compile/copy button
    btnCompile = app.CreateButton("Compile & Copy to Clipboard", 0.6, -1);
    btnCompile.SetOnTouch(btnCompile_OnTouch);
    lay.AddChild(btnCompile);

    // 7. Load persistent data
    LoadData();

    // 8. Add layout to app
    app.AddLayout(lay);

    // 9. Initial file listing if a path was loaded
    if (g_lastSelectedPath) {
        txtPath.SetText(g_lastSelectedPath);
        g_folderPath = g_lastSelectedPath;
        ListFiles(g_folderPath);
    }
}

// --- Persistence Functions ---

function LoadData() {
    // Load last selected folder path
    // API: app.GetData( name, default )
    g_lastSelectedPath = app.GetData(STORAGE_KEY_PATH, "");
    app.Debug("Loaded path: " + g_lastSelectedPath);

    // Load last selection state
    // API: app.GetData( name, default )
    var selectionJson = app.GetData(STORAGE_KEY_SELECTION, "{}");
    try {
        g_selectedFiles = JSON.parse(selectionJson);
        app.Debug("Loaded selection: " + selectionJson);
    } catch (e) {
        app.Debug("Error parsing selection data: " + e);
        g_selectedFiles = {};
    }
}

function SaveData() {
    // Save current folder path
    // API: app.SetData( name, value )
    app.SetData(STORAGE_KEY_PATH, g_folderPath);

    // Save current selection state
    var currentSelection = {};
    for (var i = 0; i < g_fileList.length; i++) {
        var item = g_fileList[i];
        currentSelection[item.path] = item.cb.GetChecked();
    }
    var selectionJson = JSON.stringify(currentSelection);
    // API: app.SetData( name, value )
    app.SetData(STORAGE_KEY_SELECTION, selectionJson);
    app.Debug("Saved selection: " + selectionJson);
}

// --- UI Event Handlers ---

function txtPath_OnEnter() {
    btnList_OnTouch();
}

function btnList_OnTouch() {
    g_folderPath = txtPath.GetText();
    ListFiles(g_folderPath);
    // Save the path immediately after listing
    // API: app.SetData( name, value )
    app.SetData(STORAGE_KEY_PATH, g_folderPath);
}

function btnSelectAll_OnTouch() {
    for (var i = 0; i < g_fileList.length; i++) {
        g_fileList[i].cb.SetChecked(true);
    }
    SaveData();
}

function btnSelectNone_OnTouch() {
    for (var i = 0; i < g_fileList.length; i++) {
        g_fileList[i].cb.SetChecked(false);
    }
    SaveData();
}

function cbFile_OnCheck(checked, fileItem) {
    // Save the state when a checkbox is toggled
    SaveData();
}

function btnCompile_OnTouch() {
    var compiledContent = "";
    var selectedCount = 0;

    for (var i = 0; i < g_fileList.length; i++) {
        var item = g_fileList[i];
        if (item.cb.GetChecked()) {
            selectedCount++;
            var filePath = item.path;

            // 1. Add Header
            compiledContent += "/* =================================================================== */\n";
            compiledContent += "/* FILE: " + filePath + " */\n";
            compiledContent += "/* =================================================================== */\n\n";

            // 2. Read File Content
            try {
                // API: app.ReadFile( file )
                var content = app.ReadFile(filePath);
                compiledContent += content + "\n\n";
            } catch (e) {
                compiledContent += "/* ERROR: Could not read file content. " + e.message + " */\n\n";
                app.ShowPopup("Error reading file: " + filePath);
            }
        }
    }

    if (selectedCount > 0) {
        // 3. Copy to Clipboard
        // API: app.SetClipboardText( text )
        app.SetClipboardText(compiledContent);
        app.ShowPopup("Copied " + selectedCount + " files to clipboard!");
    } else {
        app.ShowPopup("No files selected to compile.");
    }
}

// --- Core Logic Functions ---

/**
 * Recursively lists files of specified types in a folder and its subfolders.
 * @param {string} folderPath - The path to the folder to search.
 * @param {string} [basePath=""] - The base path for relative display.
 */
function ListFiles(folderPath) {
    // Clear previous list using the destroy-and-rebuild pattern
    scroll.RemoveChild(layScroll);
    layScroll.Destroy();
    layScroll = app.CreateLayout("linear", "Left");
    scroll.AddChild(layScroll);
    g_fileList = [];

    // API: app.FolderExists( path )
    if (!app.FolderExists(folderPath)) {
        app.ShowPopup("Folder not found: " + folderPath);
        return;
    }

    // Start recursive listing
    g_fileList = GetFilesRecursive(folderPath, folderPath);

    // Display files
    if (g_fileList.length === 0) {
        var txtNoFiles = app.CreateText("No supported files found in " + folderPath, 0.9, -1);
        txtNoFiles.SetTextColor("#000000"); // Ensure 'No files' message is black
        layScroll.AddChild(txtNoFiles);
    } else {
        for (var i = 0; i < g_fileList.length; i++) {
            var item = g_fileList[i];
            var fileName = item.path.replace(item.basePath + "/", ""); // Display path relative to the selected folder

            var cb = app.CreateCheckBox(fileName, 0.9, -1);
            cb.SetTextColor("#000000"); // Ensure checkbox text is black
            cb.SetTextSize(14);
            cb.SetOnTouch(cbFile_OnCheck, item); // Pass the item object as extra data

            // Apply persistent selection state
            var isChecked = g_selectedFiles[item.path] === true;
            cb.SetChecked(isChecked);

            item.cb = cb; // Store the CheckBox object in the item
            layScroll.AddChild(cb);
        }
    }

    // Redraw the layout to show new content
    layScroll.SetVisibility("Show");
}

/**
 * Helper function to recursively get files.
 * @param {string} currentPath - The current path being searched.
 * @param {string} basePath - The original folder path to calculate relative paths.
 * @returns {Array<Object>} - Array of file objects {path: string, basePath: string, cb: CheckBox}
 */
function GetFilesRecursive(currentPath, basePath) {
    var files = [];
    // API: app.ListFolder( path, filter, options )
    var items = app.ListFolder(currentPath);

    for (var i = 0; i < items.length; i++) {
        var itemName = items[i];
        var itemPath = currentPath + "/" + itemName;

        // API: app.IsFolder( path )
        if (app.IsFolder(itemPath)) {
            // Recursively search subfolders
            files = files.concat(GetFilesRecursive(itemPath, basePath));
        } else {
            // Check for supported file types
            var isSupported = FILE_TYPES.some(function(ext) {
                return itemName.toLowerCase().endsWith(ext);
            });

            if (isSupported) {
                files.push({
                    path: itemPath,
                    basePath: basePath,
                    cb: null // CheckBox object will be added later
                });
            }
        }
    }
    return files;
}
