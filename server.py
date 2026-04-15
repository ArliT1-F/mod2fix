import tempfile
from dataclasses import asdict
from pathlib import Path

from flask import Flask, jsonify, request

try:
    from flask_cors import CORS
except Exception:
    # Fallback no-op CORS if flask_cors is not installed
    def CORS(app, *args, **kwargs):
        return app

import mod2fix

app = Flask(__name__)
CORS(app)
MAX_LOG_LENGTH = 2_000_000

@app.route('/api/analyze', methods=['POST'])
def analyze_log():
    """Analyze crash log"""
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({'success': False, 'error': 'Invalid JSON payload'}), 400

    log_content = data.get('log_content')
    if not isinstance(log_content, str) or not log_content.strip():
        return jsonify({'success': False, 'error': 'log_content is required'}), 400

    if len(log_content) > MAX_LOG_LENGTH:
        return jsonify({'success': False, 'error': 'log_content is too large'}), 413
    
    analyzer = mod2fix.ModErrorAnalyzer()
    issues = analyzer.analyze_log(log_content)
    
    return jsonify({
        'success': True,
        'issues': issues
    })

@app.route('/api/scan-mods', methods=['POST'])
def scan_mods():
    """Scan mods folder"""
    # Handle uploaded mod files
    files = request.files.getlist('mods')
    jar_files = [
        file for file in files if (getattr(file, 'filename', '') or '').lower().endswith('.jar')
    ]
    if not jar_files:
        return jsonify({'success': False, 'error': 'No .jar files uploaded'}), 400
    
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir)
        
        # Save uploaded files
        for file in jar_files:
            raw_filename = getattr(file, 'filename', '') or ''
            filename = Path(raw_filename).name
            if filename:
                file.save(tmp_path / filename)
        
        # Scan
        dep_checker = mod2fix.DependencyChecker()
        mods = dep_checker.scan_mods_folder(tmp_path)
        missing = dep_checker.check_dependencies(mods)
        
        return jsonify({
            'success': True,
            'mods': [asdict(mod) for mod in mods],
            'missing_dependencies': missing,
            'minecraft_version': dep_checker.minecraft_version,
            'loader': dep_checker.loader_type
        })

if __name__ == '__main__':
    app.run(debug=False, port=5000)