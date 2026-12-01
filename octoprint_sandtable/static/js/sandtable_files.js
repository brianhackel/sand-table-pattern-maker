/*
 * Sand Table plugin: adds a "Preview on sand table" button to every G-code row
 * in OctoPrint's Files sidebar. Clicking it downloads the file, opens the Sand
 * Table tab and hands the G-code to the app (running in the tab's iframe), which
 * draws it on the table preview.
 *
 * The button is added by rewriting OctoPrint's file-row Knockout template, the
 * same technique the Playlist plugin uses. If OctoPrint's template ever changes
 * shape, the patch simply does nothing.
 */
$(function () {
    function SandTableFilesViewModel(parameters) {
        var self = this;
        var filesViewModel = parameters[0];

        var TAB_LINK = "#tab_plugin_sandtable_link a";
        var TAB_IFRAME = "#tab_plugin_sandtable iframe";

        var button =
            '<div class="btn btn-mini" ' +
            'data-bind="visible: $root.isSandTablePreviewable($data), click: function() { $root.previewOnSandTable($data); }" ' +
            'title="Preview on sand table"><i class="fa fa-eye"></i></div>';

        function patchTemplate() {
            var template = $("#files_template_machinecode");
            if (!template.length) {
                return;
            }
            template.text(function (i, text) {
                if (text.indexOf("previewOnSandTable") !== -1) {
                    return text;
                }
                // Preferred spot: right before the Print button (the one that
                // calls loadFile($data, true)), i.e. between Load and Print
                var beforePrint = /(<div\b[^>]*loadFile\(\$data,\s*true\))/i;
                if (beforePrint.test(text)) {
                    return text.replace(beforePrint, button + "$1");
                }
                // Fallback: first button in the action group
                return text.replace(
                    /(<div class="btn-group action-buttons">)/i,
                    "$1" + button
                );
            });
        }
        patchTemplate();
        $(document).ready(patchTemplate);

        filesViewModel.isSandTablePreviewable = function (data) {
            return !!data && /\.(gcode|gco)$/i.test(data.name || "");
        };

        filesViewModel.previewOnSandTable = function (data) {
            var url = data && data.refs && data.refs.download;
            if (!url) {
                return;
            }
            $.ajax({ url: url, dataType: "text" })
                .done(function (text) {
                    $(TAB_LINK).tab("show");
                    send({
                        type: "sandtable-preview-gcode",
                        name: data.name,
                        path: data.path,
                        origin: data.origin,
                        text: text
                    });
                })
                .fail(function () {
                    new PNotify({
                        title: "Sand Table",
                        text: "Could not download " + (data.name || "file") + " for preview.",
                        type: "error"
                    });
                });
        };

        // Post to the app iframe, waiting for it to finish loading if needed
        function send(message) {
            var frame = document.querySelector(TAB_IFRAME);
            if (!frame) {
                return;
            }
            var post = function () {
                frame.contentWindow.postMessage(message, window.location.origin);
            };
            var doc = frame.contentDocument;
            if (doc && doc.readyState === "complete") {
                post();
            } else {
                frame.addEventListener("load", post, { once: true });
            }
        }
    }

    OCTOPRINT_VIEWMODELS.push({
        construct: SandTableFilesViewModel,
        dependencies: ["filesViewModel"],
        elements: []
    });
});
