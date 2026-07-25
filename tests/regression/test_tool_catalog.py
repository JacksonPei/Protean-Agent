"""Deterministic coverage for the tool metadata shown in the dashboard."""

from __future__ import annotations

from protean.config import Settings
from protean.ops import dashboard
from protean.tools import apple, experimental
from protean.tools.mcp_client import MCPBridge
from protean.tools.registry import Tool
from tests.helpers import ScriptedClient, make_protean


def test_builtin_tools_have_function_kind_and_expected_category(tmp_path):
    app = make_protean(
        tmp_path / "home", client=ScriptedClient([]), apple_tools=False, experimental=False
    )
    expected = {
        "create_event",
        "list_events",
        "save_note",
        "manage_memory",
        "update_soul",
        "create_skill",
    }
    assert set(app.tools._tools) == expected
    agent_tools = {"save_note", "manage_memory", "update_soul", "create_skill"}
    for tool in app.tools._tools.values():
        assert tool.kind == "function"
        expected_category = "agent" if tool.name in agent_tools else "productivity"
        assert tool.category == expected_category


def test_cli_tools_are_labeled_with_their_real_execution_backend(tmp_path):
    apple_tools = apple.make_tools()
    assert {tool.kind for tool in apple_tools} == {"cli"}
    assert experimental.make_delegate_tool(Settings(home=tmp_path)).kind == "cli"
    assert experimental.make_delegate_tool(Settings(home=tmp_path)).category == "development"


def test_mcp_category_must_be_explicit_and_valid():
    assert MCPBridge._category("file-system") == "file-system"
    assert MCPBridge._category("design") == "design"
    assert MCPBridge._category("agent") == "agent"
    assert MCPBridge._category("not-a-category") == "other"
    assert MCPBridge._category(None) == "other"


def test_dashboard_catalog_exposes_kind_and_category(tmp_path, monkeypatch):
    app = make_protean(tmp_path / "home", client=ScriptedClient([]))
    monkeypatch.setattr(dashboard, "_agent", app)
    catalog = dashboard.tools_info()["catalog"]
    assert {entry["name"] for entry in catalog} == set(app.tools._tools)
    assert all({"kind", "category", "execution_note"} <= set(entry) for entry in catalog)
    assert not {"send_message", "search_web", "run_command", "browse_web", "schedule_task"} & {
        entry["name"] for entry in catalog
    }


def test_dashboard_discovers_mcp_tools_before_an_agent_exists(tmp_path, monkeypatch):
    config = tmp_path / "mcp.json"
    config.write_text('{"servers": [{"name": "demo", "command": "demo"}]}')

    class FakeBridge:
        def __init__(self, _path):
            self.errors = {}

        def start(self):
            return [
                Tool(
                    name="demo_status",
                    description="Read MCP status.",
                    input_schema={"type": "object", "properties": {}},
                    fn=lambda: "ok",
                    kind="mcp",
                    category="other",
                )
            ]

        def close(self):
            pass

    from protean.tools import mcp_client

    monkeypatch.setattr(mcp_client, "MCPBridge", FakeBridge)
    monkeypatch.setattr(dashboard, "_mcp_display_cache", {})
    monkeypatch.setattr(dashboard, "_agent", None)
    monkeypatch.setattr(dashboard, "load_settings", lambda: Settings(home=tmp_path))

    info = dashboard.tools_info()
    assert info["mcp"]["discovered"] is True
    assert any(tool["name"] == "demo_status" for tool in info["catalog"])
