%global debug_package %{nil}
%global __os_install_post %{nil}
%global _build_id_links none
Name: po-code
Version: %{po_version}
Release: 1
Summary: Lietuviška programavimo aplinka
License: MIT
URL: https://ponasobuolys.lt/po-code
AutoReqProv: no
Requires: gtk3, nss, libXScrnSaver, alsa-lib, mesa-libgbm, libxkbfile, krb5-libs, libsecret, xdg-utils, git

%description
PO-Code su lietuvišku valdymu balsu ir vietiniu kalbos atpažinimu.

%install
mkdir -p "%{buildroot}"
cp -a "%{po_source}/opt" "%{po_source}/usr" "%{buildroot}/"
touch "%{buildroot}/opt/po-code/resources/app/po-rpm"

%files
%defattr(-,root,root,-)
/opt/po-code
/usr/bin/po-code
/usr/share/applications/po-code.desktop
/usr/share/pixmaps/po-code.png
