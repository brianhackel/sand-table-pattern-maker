# coding=utf-8
from __future__ import absolute_import

import octoprint.plugin


class SandTablePlugin(
    octoprint.plugin.AssetPlugin,
    octoprint.plugin.TemplatePlugin,
):
    """Serves the Sand Table Pattern Maker web app in its own OctoPrint tab."""

    def get_template_configs(self):
        return [
            dict(
                type="tab",
                name="Sand Table",
                template="sandtable_tab.jinja2",
                custom_bindings=False,
            )
        ]

    def get_assets(self):
        # The built app lives in static/app (see `npm run build:octoprint`).
        # sandtable_files.js adds the "Preview on sand table" button to the Files list.
        return dict(js=["js/sandtable_files.js"])

    def get_update_information(self):
        return dict()


__plugin_name__ = "Sand Table Pattern Maker"
__plugin_pythoncompat__ = ">=3.7,<4"
__plugin_implementation__ = SandTablePlugin()
