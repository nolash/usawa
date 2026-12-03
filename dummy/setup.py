import os

from setuptools import setup

script_dir = os.path.realpath(os.path.dirname(__file__))
aux_dir = os.path.join(script_dir, 'aux')
varints_dir = os.path.join(aux_dir, 'varints', 'varints')

requirements = []
f = open(os.path.join(script_dir, 'requirements.txt'), 'r')
while True:
    v = f.readline()
    if len(v) == 0:
        break
    requirements.append(v)
f.close()
requirements.append("varints@file://" + varints_dir)

requirements_gui = []
f = open(os.path.join(script_dir, 'requirements_gui.txt'), 'r')
while True:
    v = f.readline()
    if len(v) == 0:
        break
    requirements.append(v)
f.close()

setup(
        install_requires=requirements,
        extras_require={
            'gui': requirements_gui,
            },
        )
