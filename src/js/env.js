var env = {
    "app": {
        "version": "0.1.0",
        "framerate": 10
    },
    "canvas": {
        "width": 648,
        "height": 320
    },
    "table" : {
        "format": "cartesian",
        "units": "mm",
        "x": {
            "min": 0.0,
            "max": 520.0
        },
        "y": {
            "min": 0.0,
            "max": 225.0
        }
    },
    "motor": {
        "speed": 2000.0
    },
    "ball": {
        "diameter": 20.0
    },
    "gcode": {
        "command": "G1"
    },
    "recalculate_pattern": false,
    "mouse": {
        "pressed": false,
        "x": null,
        "y": null
    }
};

export default env;