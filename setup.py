# coding=utf-8
from setuptools import setup

setup(
    name="OctoPrint-SandTable",
    version="0.1.0",
    description="Sand Table Pattern Maker as an OctoPrint tab",
    packages=["octoprint_sandtable"],
    include_package_data=True,
    package_data={"octoprint_sandtable": ["templates/*", "static/**/*"]},
    install_requires=["OctoPrint"],
    entry_points={"octoprint.plugin": ["sandtable = octoprint_sandtable"]},
)
