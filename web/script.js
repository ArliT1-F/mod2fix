// Tab switching
document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
        const tabName = tab.dataset.tab;
        
        document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        
        tab.classList.add('active');
        document.getElementById(`${tabName}-tab`).classList.add('active');
    });
});

// Drag and drop
const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');

dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('dragover');
});

dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('dragover');
});

dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    
    const files = e.dataTransfer.files;
    if (files.length > 0) {
        handleLogFile(files[0]);
    }
});

fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
        handleLogFile(e.target.files[0]);
    }
});

// Handle log file
function handleLogFile(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
        document.getElementById('log-paste').value = e.target.result;
        analyzeLog(e.target.result);
    };
    reader.readAsText(file);
}

// Analyze button
document.getElementById('analyze-btn').addEventListener('click', () => {
    const logContent = document.getElementById('log-paste').value;
    if (logContent.trim()) {
        analyzeLog(logContent);
    } else {
        alert('Please paste a crash log or upload a file');
    }
});

// Scan button
document.getElementById('scan-btn').addEventListener('click', () => {
    const files = document.getElementById('folder-input').files;
    if (files.length > 0) {
        scanModsFolder(files);
    } else {
        alert('Please select your mods folder');
    }
});

// Analysis function
async function analyzeLog(logContent) {
    showLoading(true);

    try {
        const response = await fetch('/api/analyze', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ log_content: logContent })
        });

        const payload = await response.json();
        if (!response.ok || !payload.success) {
            throw new Error(payload.error || 'Backend analysis failed');
        }

        displayResults(normalizeAnalyzeResults(payload));
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        alert(`Failed to analyze log: ${message}`);
    } finally {
        showLoading(false);
    }
}

function normalizeAnalyzeResults(payload) {
    const issues = Array.isArray(payload.issues) ? payload.issues : [];
    return {
        errors: issues.map((issue) => ({
            type: formatErrorType(issue.error_type || 'unknown'),
            mod: issue.mod_name || 'Unknown',
            reason: issue.reason || 'Unknown issue',
            solution: issue.solution || 'No automatic fix available',
            context: issue.context || ''
        })),
        missingDeps: [],
        mcVersion: 'Unknown',
        loader: 'Unknown'
    };
}

function normalizeScanResults(payload) {
    const missingDeps = [];
    const missingData = payload.missing_dependencies || {};

    Object.entries(missingData).forEach(([modId, deps]) => {
        const depList = Array.isArray(deps) ? deps : [];
        depList.forEach((dep) => {
            const info = dep.download_info || null;
            missingDeps.push({
                mod: modId,
                required: dep.id || 'unknown',
                downloadInfo: info
                    ? {
                          name: info.name || dep.id || 'unknown',
                          pageUrl: info.page_url || null,
                          versionUrl: info.version_url || null,
                          downloadUrl: info.download_url || null
                      }
                    : null
            });
        });
    });

    return {
        errors: [],
        missingDeps,
        mcVersion: payload.minecraft_version || 'Unknown',
        loader: payload.loader ? payload.loader.toUpperCase() : 'Unknown'
    };
}

function formatErrorType(errorType) {
    return String(errorType)
        .split('_')
        .filter(Boolean)
        .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
        .join(' ');
}

function escapeHtml(value) {
    return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#039;');
}

function safeExternalUrl(url) {
    if (typeof url !== 'string') {
        return null;
    }

    if (url.startsWith('https://') || url.startsWith('http://')) {
        return url;
    }

    return null;
}

function renderDownloadLinks(downloadInfo, mcVersion) {
    if (!downloadInfo) {
        return '';
    }

    const links = [];
    const pageUrl = safeExternalUrl(downloadInfo.pageUrl);
    const versionUrl = safeExternalUrl(downloadInfo.versionUrl);
    const downloadUrl = safeExternalUrl(downloadInfo.downloadUrl);

    if (pageUrl) {
        links.push(`
            <a href="${escapeHtml(pageUrl)}" target="_blank" rel="noopener noreferrer" class="download-link">
                🔗 Mod Page
            </a>
        `);
    }
    if (versionUrl) {
        links.push(`
            <a href="${escapeHtml(versionUrl)}" target="_blank" rel="noopener noreferrer" class="download-link">
                📦 Version for ${escapeHtml(mcVersion)}
            </a>
        `);
    }
    if (downloadUrl) {
        links.push(`
            <a href="${escapeHtml(downloadUrl)}" target="_blank" rel="noopener noreferrer" class="download-link">
                📥 Direct Download
            </a>
        `);
    }

    if (links.length === 0) {
        return '';
    }

    return `
        <div style="margin-top: 15px;">
            ${links.join('')}
        </div>
    `;
}

// Display results
function displayResults(results) {
    const resultsDiv = document.getElementById('results');
    const contentDiv = document.getElementById('results-content');
    
    let html = '';
    
    // Header info
    html += `
        <div class="success-card">
            <h3>🎮 Detected Configuration</h3>
            <p><strong>Minecraft Version:</strong> ${escapeHtml(results.mcVersion)}</p>
            <p><strong>Mod Loader:</strong> ${escapeHtml(results.loader)}</p>
        </div>
    `;
    
    // Missing dependencies
    if (results.missingDeps.length > 0) {
        html += '<h3 style="margin-top: 30px;">📦 Missing Dependencies</h3>';
        results.missingDeps.forEach(dep => {
            html += `
                <div class="dependency-card">
                    <div class="mod-name">❌ ${escapeHtml(dep.required)}</div>
                    <p>Required by: <strong>${escapeHtml(dep.mod)}</strong></p>
                    ${renderDownloadLinks(dep.downloadInfo, results.mcVersion)}
                </div>
            `;
        });
    }
    
    // Other errors
    if (results.errors.length > 0) {
        html += '<h3 style="margin-top: 30px;">🔍 Detected Errors</h3>';
        results.errors.forEach(error => {
            html += `
                <div class="error-card">
                    <div class="mod-name">❌ ${escapeHtml(error.type)}</div>
                    <p><strong>Mod:</strong> ${escapeHtml(error.mod || 'Unknown')}</p>
                    <p><strong>Reason:</strong> ${escapeHtml(error.reason)}</p>
                    <p><strong>Solution:</strong> ${escapeHtml(error.solution)}</p>
                </div>
            `;
        });
    }
    
    if (results.errors.length === 0 && results.missingDeps.length === 0) {
        html += `
            <div class="success-card">
                <h3>✅ No Issues Detected</h3>
                <p>Your mod configuration appears to be correct!</p>
            </div>
        `;
    }
    
    contentDiv.innerHTML = html;
    resultsDiv.style.display = 'block';
    resultsDiv.scrollIntoView({ behavior: 'smooth' });
}

function showLoading(show) {
    document.getElementById('loading').style.display = show ? 'block' : 'none';
    document.getElementById('results').style.display = show ? 'none' : 'block';
}

// Scan mods folder
async function scanModsFolder(files) {
    showLoading(true);

    try {
        const formData = new FormData();
        Array.from(files).forEach((file) => {
            if (file.name.toLowerCase().endsWith('.jar')) {
                formData.append('mods', file, file.name);
            }
        });

        if (!formData.has('mods')) {
            throw new Error('Please select at least one .jar file');
        }

        const response = await fetch('/api/scan-mods', {
            method: 'POST',
            body: formData
        });

        const payload = await response.json();
        if (!response.ok || !payload.success) {
            throw new Error(payload.error || 'Backend dependency scan failed');
        }

        displayResults(normalizeScanResults(payload));
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        alert(`Failed to scan mods: ${message}`);
    } finally {
        showLoading(false);
    }
}