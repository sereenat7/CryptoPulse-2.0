import sys
sys.path.append(r'c:\Users\HP\Desktop\New folder\cryptplus')
from scanner import qms_engine

print(qms_engine.calculate_ecosystem_qms({'badvendor': []}, bank_qms=50))
