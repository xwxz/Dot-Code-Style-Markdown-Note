// Global state
let directoryHandle = null;
let currentFile = null;
let fileTree = {};

// DOM elements
const selectDirBtn = document.getElementById('selectDirBtn');
const workspaceInfo = document.getElementById('workspaceInfo');
const fileTreeEl = document.getElementById('fileTree');
const editor = document.getElementById('editor');
const preview = document.getElementById('preview');
const newFolderBtn = document.getElementById('newFolderBtn');
const newFileBtn = document.getElementById('newFileBtn');

// Note: In Chrome extensions, directory access cannot be persisted.
// Users need to re-select the directory each session.
// This is a limitation of the File System Access API in extensions.

// Initialize
async function init() {
    editor.addEventListener('input', updatePreview);
    // Note: Directory access cannot be persisted in extensions - user must re-select each time
}

// Select working directory
selectDirBtn.addEventListener('click', async () => {
    try {
        directoryHandle = await window.showDirectoryPicker();
        workspaceInfo.textContent = '📁 ' + directoryHandle.name;
        await refreshFileTree();
    } catch (err) {
        if (err.name !== 'AbortError') {
            console.error('Failed to select directory:', err);
            alert('操作失败: ' + err.message);
        }
    }
});

// Refresh file tree
async function refreshFileTree() {
    if (!directoryHandle) return;
    fileTree = await buildFileTree(directoryHandle);
    renderFileTree(fileTree, fileTreeEl);
}

// Build file tree
async function buildFileTree(handle, path = '') {
    const tree = { type: 'folder', name: handle.name, path: path, children: {} };

    for await (const entry of handle.values()) {
        const entryPath = path ? `${path}/${entry.name}` : entry.name;

        if (entry.kind === 'directory') {
            tree.children[entry.name] = await buildFileTree(entry, entryPath);
        } else if (entry.name.endsWith('.md')) {
            tree.children[entry.name] = { type: 'file', name: entry.name, path: entryPath, handle: entry };
        }
    }

    // Sort: folders first, then files
    const sorted = {};
    Object.keys(tree.children).sort((a, b) => {
        const aIsFolder = tree.children[a].type === 'folder';
        const bIsFolder = tree.children[b].type === 'folder';
        if (aIsFolder && !bIsFolder) return -1;
        if (!aIsFolder && bIsFolder) return 1;
        return a.localeCompare(b);
    }).forEach(key => sorted[key] = tree.children[key]);
    tree.children = sorted;

    return tree;
}

// Render file tree
function renderFileTree(tree, container, level = 0) {
    container.innerHTML = '';

    Object.values(tree.children).forEach(item => {
        const div = document.createElement('div');
        div.className = `tree-item ${item.type}`;
        div.style.paddingLeft = `${level * 16 + 8}px`;
        div.dataset.path = item.path;
        div.dataset.type = item.type;

        const icon = document.createElement('span');
        icon.textContent = item.type === 'folder' ? '📁' : '📄';

        const name = document.createElement('span');
        name.className = 'name';
        name.textContent = item.name;

        div.appendChild(icon);
        div.appendChild(name);

        // Add delete button to each item
        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'delete-btn';
        deleteBtn.textContent = '✕';
        deleteBtn.title = '删除';
        deleteBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            await deleteItem(item);
        });
        div.appendChild(deleteBtn);

        if (item.type === 'folder') {
            const toggle = document.createElement('span');
            toggle.textContent = '▶';
            toggle.style.fontSize = '10px';
            toggle.style.marginRight = '4px';
            div.insertBefore(toggle, icon);

            div.addEventListener('click', (e) => {
                e.stopPropagation();
                const children = div.nextElementSibling;
                if (children && children.classList.contains('tree-children')) {
                    children.classList.toggle('collapsed');
                    toggle.textContent = children.classList.contains('collapsed') ? '▶' : '▼';
                }
            });
        }

        div.addEventListener('click', () => selectItem(item, div));
        container.appendChild(div);

        if (item.type === 'folder' && item.children) {
            const childrenContainer = document.createElement('div');
            childrenContainer.className = 'tree-children';
            renderFileTree(item, childrenContainer, level + 1);
            container.appendChild(childrenContainer);
        }
    });
}

// Select file/folder
async function selectItem(item, element) {
    document.querySelectorAll('.tree-item.active').forEach(el => el.classList.remove('active'));
    element.classList.add('active');

    if (item.type === 'file') {
        await openFile(item);
    }
}

// Open file
async function openFile(item) {
    try {
        const file = await item.handle.getFile();
        const content = await file.text();
        currentFile = item;
        editor.value = content;
        updatePreview();
    } catch (err) {
        console.error('Failed to open file:', err);
        alert('打开文件失败: ' + err.message);
    }
}

// Update preview
function updatePreview() {
    const content = editor.value;
    if (!content.trim()) {
        preview.innerHTML = '<div class="empty-state"><p>👈 在左侧选择或创建文件开始编辑</p><p>Markdown 预览将实时显示在这里</p></div>';
        return;
    }
    preview.innerHTML = marked.parse(content);
}

// New folder
newFolderBtn.addEventListener('click', () => {
    if (!directoryHandle) { alert('请先选择工作目录'); return; }
    document.getElementById('folderModal').classList.remove('hidden');
    document.getElementById('folderNameInput').focus();
});

function closeFolderModal() {
    document.getElementById('folderModal').classList.add('hidden');
    document.getElementById('folderNameInput').value = '';
}

async function createFolder() {
    const name = document.getElementById('folderNameInput').value.trim();
    if (!name) { alert('请输入文件夹名称'); return; }
    if (!directoryHandle) { alert('请先选择工作目录'); return; }

    try {
        await directoryHandle.getDirectoryHandle(name, { create: true });
        closeFolderModal();
        await refreshFileTree();
    } catch (err) {
        console.error('Failed to create folder:', err);
        alert('操作失败: ' + err.message);
    }
}

// New file
newFileBtn.addEventListener('click', () => {
    if (!directoryHandle) { alert('请先选择工作目录'); return; }
    document.getElementById('fileModal').classList.remove('hidden');
    document.getElementById('fileNameInput').focus();
});

function closeFileModal() {
    document.getElementById('fileModal').classList.add('hidden');
    document.getElementById('fileNameInput').value = '';
}

async function createFile() {
    let name = document.getElementById('fileNameInput').value.trim();
    if (!name) { alert('请输入文件名'); return; }
    if (!name.endsWith('.md')) name += '.md';
    if (!directoryHandle) { alert('请先选择工作目录'); return; }

    try {
        const fileHandle = await directoryHandle.getFileHandle(name, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write('');
        await writable.close();

        closeFileModal();
        await refreshFileTree();

        // Open new file
        currentFile = { type: 'file', name: name, path: name, handle: fileHandle };
        editor.value = '';
        updatePreview();

        document.querySelectorAll('.tree-item').forEach(el => {
            if (el.dataset.path === name) el.classList.add('active');
        });
    } catch (err) {
        console.error('Failed to create file:', err);
        alert('操作失败: ' + err.message);
    }
}

// Delete item (with double confirmation)
async function deleteItem(item) {
    // First confirmation
    if (!confirm(`确定要删除 "${item.name}" 吗？`)) return;

    // Second confirmation
    const typeName = item.type === 'folder' ? '文件夹' : '文件';
    if (!confirm(`再次确认：永久删除 ${typeName} "${item.name}"？此操作不可恢复！`)) return;

    try {
        await deleteEntry(item.path, item.type);
        await refreshFileTree();

        if (currentFile && currentFile.path === item.path) {
            currentFile = null;
            editor.value = '';
            updatePreview();
        }
    } catch (err) {
        console.error('Failed to delete:', err);
        alert('操作失败: ' + err.message);
    }
}

async function deleteEntry(path, type) {
    const parts = path.split('/');
    let currentHandle = directoryHandle;

    for (let i = 0; i < parts.length - 1; i++) {
        currentHandle = await currentHandle.getDirectoryHandle(parts[i]);
    }

    const entryName = parts[parts.length - 1];
    await currentHandle.removeEntry(entryName, { recursive: true });
}

// Save (Ctrl+S)
editor.addEventListener('keydown', async (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        await saveCurrentFile();
    }
});

async function saveCurrentFile() {
    if (!currentFile) return;
    try {
        const writable = await currentFile.handle.createWritable();
        await writable.write(editor.value);
        await writable.close();
    } catch (err) {
        console.error('Failed to save:', err);
        alert('保存失败: ' + err.message);
    }
}

// Keyboard handlers
document.getElementById('folderNameInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') createFolder(); });
document.getElementById('fileNameInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') createFile(); });

// Modal close on overlay click
document.querySelectorAll('.modal-overlay').forEach(modal => {
    modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.classList.add('hidden');
    });
});

// Button event listeners (replacing inline onclick)
document.getElementById('cancelFolderBtn').addEventListener('click', closeFolderModal);
document.getElementById('confirmFolderBtn').addEventListener('click', createFolder);
document.getElementById('cancelFileBtn').addEventListener('click', closeFileModal);
document.getElementById('confirmFileBtn').addEventListener('click', createFile);

// Run init
init();
