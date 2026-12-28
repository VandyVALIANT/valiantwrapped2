import pytest

from pipeline.stamp import stamp_site, stamp_text


def test_stamps_relative_imports_only():
    src = 'import { a } from "./util.js";\nimport * as b from "../x/y.js";\nimport c from "https://cdn.example/lib.js";\n'
    out = stamp_text(src, "abc")
    assert 'from "./util.js?v=abc"' in out
    assert 'from "../x/y.js?v=abc"' in out
    assert '"https://cdn.example/lib.js"' in out


def test_stamps_html_and_is_idempotent(tmp_path):
    (tmp_path / "js" / "sections").mkdir(parents=True)
    (tmp_path / "index.html").write_text(
        '<link rel="stylesheet" href="css/styles.css">\n<script type="module" src="js/app.js"></script>\n'
        '<script src="https://cdn.jsdelivr.net/npm/echarts@6.1.0/dist/echarts.min.js"></script>\n')
    (tmp_path / "js" / "app.js").write_text('import * as s from "./sections/s.js";\n')
    (tmp_path / "js" / "sections" / "s.js").write_text('import { el } from "../util.js";\n')
    assert stamp_site(tmp_path, "v1") == 3
    html = (tmp_path / "index.html").read_text()
    assert 'href="css/styles.css?v=v1"' in html and 'src="js/app.js?v=v1"' in html
    assert "echarts.min.js\"" in html
    assert stamp_site(tmp_path, "v1") == 0  # already stamped URLs are left alone


def test_rejects_odd_versions(tmp_path):
    with pytest.raises(ValueError):
        stamp_site(tmp_path, 'x" onload="y')
